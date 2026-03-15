import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiKeyRepo } from '../../database/repos/api-key/api-key.repo';
import { CreateApiKeyDto, UpdateApiKeyDto } from './dto/api-key.dto';

@Injectable()
export class ApiKeyService {
  constructor(private readonly apiKeyRepo: ApiKeyRepo) {}

  async create(
    dto: CreateApiKeyDto,
    userId: string,
    workspaceId: string,
  ) {
    return this.apiKeyRepo.create({
      name: dto.name,
      creatorId: userId,
      workspaceId,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
    });
  }

  async list(
    workspaceId: string,
    opts: { cursor?: string; adminView?: boolean; userId: string },
  ) {
    return this.apiKeyRepo.findByWorkspace(workspaceId, {
      cursor: opts.cursor,
      creatorId: opts.adminView ? undefined : opts.userId,
    });
  }

  async update(
    dto: UpdateApiKeyDto,
    userId: string,
    workspaceId: string,
    isAdmin: boolean,
  ) {
    const key = await this.apiKeyRepo.findById(dto.apiKeyId, workspaceId);
    if (!key) throw new NotFoundException('API key not found');

    if (!isAdmin && key.creatorId !== userId) {
      throw new ForbiddenException('You do not have permission to update this API key');
    }

    return this.apiKeyRepo.update(dto.apiKeyId, workspaceId, dto.name);
  }

  async revoke(
    apiKeyId: string,
    userId: string,
    workspaceId: string,
    isAdmin: boolean,
  ) {
    const key = await this.apiKeyRepo.findById(apiKeyId, workspaceId);
    if (!key) throw new NotFoundException('API key not found');

    if (!isAdmin && key.creatorId !== userId) {
      throw new ForbiddenException('You do not have permission to revoke this API key');
    }

    await this.apiKeyRepo.revoke(apiKeyId, workspaceId);
  }
}
