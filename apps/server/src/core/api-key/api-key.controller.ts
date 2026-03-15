import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiKeyService } from './api-key.service';
import {
  CreateApiKeyDto,
  ListApiKeysDto,
  RevokeApiKeyDto,
  UpdateApiKeyDto,
} from './dto/api-key.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { UserRole } from '../../common/helpers/types/permission';

@UseGuards(JwtAuthGuard)
@Controller('api-keys')
export class ApiKeyController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  async list(
    @Body() dto: ListApiKeysDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const isAdmin =
      user.role === UserRole.ADMIN || user.role === UserRole.OWNER;

    // Check if API is restricted to admins
    const settings = (workspace?.settings ?? {}) as Record<string, any>;
    if (settings?.api?.restrictToAdmins && !isAdmin) {
      throw new ForbiddenException(
        'API key management is restricted to workspace admins.',
      );
    }

    return this.apiKeyService.list(workspace.id, {
      cursor: dto.cursor,
      adminView: dto.adminView && isAdmin,
      userId: user.id,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  async create(
    @Body() dto: CreateApiKeyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const isAdmin =
      user.role === UserRole.ADMIN || user.role === UserRole.OWNER;

    const settings = (workspace?.settings ?? {}) as Record<string, any>;
    if (settings?.api?.restrictToAdmins && !isAdmin) {
      throw new ForbiddenException(
        'API key creation is restricted to workspace admins.',
      );
    }

    return this.apiKeyService.create(dto, user.id, workspace.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  async update(
    @Body() dto: UpdateApiKeyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const isAdmin =
      user.role === UserRole.ADMIN || user.role === UserRole.OWNER;

    return this.apiKeyService.update(dto, user.id, workspace.id, isAdmin);
  }

  @HttpCode(HttpStatus.OK)
  @Post('revoke')
  async revoke(
    @Body() dto: RevokeApiKeyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const isAdmin =
      user.role === UserRole.ADMIN || user.role === UserRole.OWNER;

    return this.apiKeyService.revoke(
      dto.apiKeyId,
      user.id,
      workspace.id,
      isAdmin,
    );
  }
}
