import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '../../types/kysely.types';
import {
  executeWithCursorPagination,
  CursorPaginationResult,
} from '../../pagination/cursor-pagination';
import { sql } from 'kysely';
import * as crypto from 'crypto';

export interface ApiKeyEntity {
  id: string;
  name: string | null;
  creatorId: string;
  workspaceId: string;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface ApiKeyWithCreator extends ApiKeyEntity {
  creator: { id: string; name: string; email: string; avatarUrl: string | null };
}

@Injectable()
export class ApiKeyRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  generateToken(): string {
    return 'dm_' + crypto.randomBytes(32).toString('hex');
  }

  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async create(data: {
    name: string;
    creatorId: string;
    workspaceId: string;
    expiresAt?: Date | null;
  }): Promise<ApiKeyEntity & { token: string }> {
    const rawToken = this.generateToken();
    const tokenHash = this.hashToken(rawToken);

    const row = await this.db
      .insertInto('apiKeys')
      .values({
        name: data.name,
        creatorId: data.creatorId,
        workspaceId: data.workspaceId,
        expiresAt: data.expiresAt ?? null,
        tokenHash,
      } as any)
      .returningAll()
      .executeTakeFirst();

    return { ...(row as any), token: rawToken };
  }

  async findByTokenHash(tokenHash: string): Promise<ApiKeyEntity | null> {
    const row = await this.db
      .selectFrom('apiKeys')
      .selectAll()
      .where(sql`token_hash`, '=', tokenHash)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();

    if (!row) return null;

    // Check expiry
    const entity = row as any as ApiKeyEntity;
    if (entity.expiresAt && new Date(entity.expiresAt) < new Date()) {
      return null;
    }

    return entity;
  }

  async findByWorkspace(
    workspaceId: string,
    opts: {
      cursor?: string;
      limit?: number;
      creatorId?: string;
    } = {},
  ): Promise<CursorPaginationResult<ApiKeyWithCreator>> {
    const limit = opts.limit ?? 10;

    let query = this.db
      .selectFrom('apiKeys')
      .innerJoin('users', 'users.id', 'apiKeys.creatorId')
      .select([
        'apiKeys.id',
        'apiKeys.name',
        'apiKeys.creatorId',
        'apiKeys.workspaceId',
        'apiKeys.expiresAt',
        'apiKeys.lastUsedAt',
        'apiKeys.createdAt',
        'apiKeys.updatedAt',
        'apiKeys.deletedAt',
        sql<object>`json_build_object('id', users.id, 'name', users.name, 'email', users.email, 'avatarUrl', users.avatar_url)`.as('creator'),
      ])
      .where('apiKeys.workspaceId', '=', workspaceId)
      .where('apiKeys.deletedAt', 'is', null);

    if (opts.creatorId) {
      query = query.where('apiKeys.creatorId', '=', opts.creatorId);
    }

    return executeWithCursorPagination(query as any, {
      perPage: limit,
      cursor: opts.cursor,
      fields: [
        { expression: 'apiKeys.createdAt', direction: 'desc' },
        { expression: 'apiKeys.id', direction: 'desc' },
      ],
      parseCursor: (cursor) => ({
        createdAt: new Date(cursor.createdAt),
        id: cursor.id,
      }),
    }) as any;
  }

  async findById(id: string, workspaceId: string): Promise<ApiKeyEntity | null> {
    const row = await this.db
      .selectFrom('apiKeys')
      .selectAll()
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    return (row as any) ?? null;
  }

  async update(id: string, workspaceId: string, name: string): Promise<ApiKeyEntity> {
    const row = await this.db
      .updateTable('apiKeys')
      .set({ name, updatedAt: new Date() })
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .returningAll()
      .executeTakeFirst();
    return row as any;
  }

  async revoke(id: string, workspaceId: string): Promise<void> {
    await this.db
      .updateTable('apiKeys')
      .set({ deletedAt: new Date() })
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .execute();
  }

  async touchLastUsed(id: string): Promise<void> {
    await this.db
      .updateTable('apiKeys')
      .set({ lastUsedAt: new Date() })
      .where('id', '=', id)
      .execute();
  }
}
