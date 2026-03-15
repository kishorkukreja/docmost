import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { AiAction, AiGenerateDto } from './dto/ai.dto';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText, streamText } from 'ai';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(private readonly environmentService: EnvironmentService) {}

  private getModel() {
    const driver = this.environmentService.getAiDriver();
    const modelName = this.environmentService.getAiCompletionModel();

    if (!driver || !modelName) {
      throw new BadRequestException('AI is not configured. Set AI_DRIVER and AI_COMPLETION_MODEL environment variables.');
    }

    switch (driver) {
      case 'openai': {
        const openai = createOpenAI({ apiKey: this.environmentService.getOpenAiApiKey() });
        return openai(modelName);
      }
      case 'openai-compatible': {
        const openaiCompatible = createOpenAICompatible({
          name: 'openai-compatible',
          apiKey: this.environmentService.getOpenAiApiKey(),
          baseURL: this.environmentService.getOpenAiApiUrl(),
        });
        return openaiCompatible(modelName);
      }
      case 'gemini': {
        const google = createGoogleGenerativeAI({ apiKey: this.environmentService.getGeminiApiKey() });
        return google(modelName);
      }
      case 'ollama': {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { createOllama } = require('ai-sdk-ollama');
        const ollama = createOllama({ baseURL: this.environmentService.getOllamaApiUrl() + '/api' });
        return ollama(modelName);
      }
      default:
        throw new BadRequestException(`Unsupported AI driver: ${driver}`);
    }
  }

  private buildSystemPrompt(dto: AiGenerateDto): string {
    const baseInstruction = 'You are a helpful writing assistant. Return only the requested text without any additional commentary, preamble, or markdown formatting unless specifically asked.';

    switch (dto.action) {
      case AiAction.IMPROVE_WRITING:
        return `${baseInstruction} Improve the writing quality, clarity, and flow of the provided text while preserving its meaning and intent.`;
      case AiAction.FIX_SPELLING_GRAMMAR:
        return `${baseInstruction} Fix all spelling and grammar mistakes in the provided text. Return the corrected text only.`;
      case AiAction.MAKE_SHORTER:
        return `${baseInstruction} Make the provided text shorter and more concise while preserving the key information.`;
      case AiAction.MAKE_LONGER:
        return `${baseInstruction} Expand the provided text with more details, examples, and elaboration.`;
      case AiAction.SIMPLIFY:
        return `${baseInstruction} Simplify the provided text to make it easier to understand for a general audience.`;
      case AiAction.CHANGE_TONE:
        return `${baseInstruction} Rewrite the provided text with a more professional and formal tone.`;
      case AiAction.SUMMARIZE:
        return `${baseInstruction} Provide a concise summary of the provided text.`;
      case AiAction.EXPLAIN:
        return `${baseInstruction} Explain the provided text in simple, clear terms.`;
      case AiAction.CONTINUE_WRITING:
        return `${baseInstruction} Continue writing from where the provided text leaves off, maintaining the same style and tone.`;
      case AiAction.TRANSLATE:
        return `${baseInstruction} Translate the provided text to English. If it is already in English, translate it to Spanish.`;
      case AiAction.CUSTOM:
        return `${baseInstruction} Follow the user's custom instruction.`;
      default:
        return baseInstruction;
    }
  }

  private buildUserMessage(dto: AiGenerateDto): string {
    if (dto.action === AiAction.CUSTOM && dto.prompt) {
      return `${dto.prompt}\n\nText:\n${dto.content}`;
    }
    return dto.content;
  }

  async generate(dto: AiGenerateDto): Promise<{ content: string; usage?: object }> {
    const model = this.getModel();
    const system = this.buildSystemPrompt(dto);
    const userMessage = this.buildUserMessage(dto);

    try {
      const result = await generateText({
        model,
        system,
        messages: [{ role: 'user', content: userMessage }],
      });

      return {
        content: result.text,
        usage: {
          promptTokens: result.usage?.promptTokens,
          completionTokens: result.usage?.completionTokens,
          totalTokens: result.usage?.totalTokens,
        },
      };
    } catch (err) {
      this.logger.error('AI generation failed', err);
      throw new BadRequestException('AI generation failed: ' + (err?.message ?? 'Unknown error'));
    }
  }

  async *generateStream(dto: AiGenerateDto): AsyncGenerator<string> {
    const model = this.getModel();
    const system = this.buildSystemPrompt(dto);
    const userMessage = this.buildUserMessage(dto);

    const result = streamText({
      model,
      system,
      messages: [{ role: 'user', content: userMessage }],
    });

    for await (const chunk of result.textStream) {
      yield chunk;
    }
  }
}
