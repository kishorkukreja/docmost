import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AiService } from './ai.service';
import { AiGenerateDto } from './dto/ai.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { Workspace } from '@docmost/db/types/entity.types';
import { FastifyReply } from 'fastify';

@UseGuards(JwtAuthGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @HttpCode(HttpStatus.OK)
  @Post('generate')
  async generate(
    @Body() dto: AiGenerateDto,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const settings = (workspace?.settings ?? {}) as Record<string, any>;
    if (!settings?.ai?.generative) {
      throw new BadRequestException('Generative AI is not enabled for this workspace.');
    }
    return this.aiService.generate(dto);
  }

  @Post('generate/stream')
  async generateStream(
    @Body() dto: AiGenerateDto,
    @AuthWorkspace() workspace: Workspace,
    @Res() reply: FastifyReply,
  ) {
    const settings = (workspace?.settings ?? {}) as Record<string, any>;
    if (!settings?.ai?.generative) {
      reply.status(403).send({ error: 'Generative AI is not enabled for this workspace.' });
      return;
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });

    try {
      for await (const chunk of this.aiService.generateStream(dto)) {
        reply.raw.write(`data: ${JSON.stringify({ content: chunk })}\n\n`);
      }
      reply.raw.write('data: [DONE]\n\n');
    } catch (err) {
      reply.raw.write(`data: ${JSON.stringify({ error: err?.message ?? 'Stream failed' })}\n\n`);
    } finally {
      reply.raw.end();
    }
  }
}
