import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';

import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';

import { CreateSourceDto } from './dto/create-source.dto';
import { SourcesQueryDto, SourceSortBy } from './dto/sources-query.dto';
import { SourceResponseDto } from './dto/source-response.dto';
import { UpdateSourceDto } from './dto/update-source.dto';
import { Source } from './entities/source.entity';

export interface PaginatedSources {
  items: SourceResponseDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

@Injectable()
export class SourcesService {
  constructor(
    @InjectRepository(Source)
    private readonly sources: Repository<Source>,
    private readonly dataSource: DataSource,
    private readonly domainAudit: DomainAuditService,
  ) {}

  async findAll(query: SourcesQueryDto): Promise<PaginatedSources> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const sortBy = query.sortBy ?? SourceSortBy.Title;
    const sortOrder = query.sortOrder ?? 'ASC';

    const sortColumns: Record<SourceSortBy, string> = {
      [SourceSortBy.Title]: 'source.title',
      [SourceSortBy.SourceType]: 'source.source_type',
      [SourceSortBy.CreatedAt]: 'source.created_at',
    };

    const qb = this.sources.createQueryBuilder('source');

    if (query.search) {
      const escapedSearch = query.search.replace(/[\\%_]/g, '\\$&');

      qb.andWhere(
        `(
          source.title ILIKE :search ESCAPE '\\'
          OR source.reference ILIKE :search ESCAPE '\\'
          OR source.author_publisher ILIKE :search ESCAPE '\\'
        )`,
        { search: `%${escapedSearch}%` },
      );
    }

    const total = await qb.getCount();

    const rows = await qb
      .orderBy(sortColumns[sortBy], sortOrder)
      .addOrderBy('source.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return {
      items: rows.map((row) => SourceResponseDto.fromEntity(row)),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<SourceResponseDto> {
    const source = await this.findEntity(id);
    return SourceResponseDto.fromEntity(source);
  }

  async create(
    dto: CreateSourceDto,
    actorUserId: string,
  ): Promise<SourceResponseDto> {
    this.validateLocation(dto.url, dto.reference);

    const saved = await this.dataSource.transaction(async (manager) => {
      const source = manager.create(Source, {
        title: dto.title,
        sourceType: dto.sourceType,
        url: dto.url ?? null,
        reference: dto.reference ?? null,
        authorPublisher: dto.authorPublisher ?? null,
        publicationYear: dto.publicationYear ?? null,
      });

      const created = await manager.save(Source, source);

      await this.domainAudit.record(manager, {
        actorUserId,
        entityType: DomainAuditEntityType.Source,
        entityId: created.id,
        action: DomainAuditAction.Create,
        changes: {
          title: created.title,
          sourceType: created.sourceType,
          url: created.url,
          reference: created.reference,
          authorPublisher: created.authorPublisher,
          publicationYear: created.publicationYear,
        },
      });

      return created;
    });

    return SourceResponseDto.fromEntity(saved);
  }

  async update(
    id: string,
    dto: UpdateSourceDto,
    actorUserId: string,
  ): Promise<SourceResponseDto> {
    const saved = await this.dataSource.transaction(async (manager) => {
      const source = await manager.findOne(Source, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!source) {
        throw new NotFoundException('Source not found');
      }

      const url = dto.url !== undefined ? dto.url : source.url;
      const reference =
        dto.reference !== undefined ? dto.reference : source.reference;

      this.validateLocation(url, reference);

      const changes: Record<string, unknown> = {};

      for (const key of [
        'title',
        'sourceType',
        'url',
        'reference',
        'authorPublisher',
        'publicationYear',
      ] as const) {
        if (dto[key] !== undefined && dto[key] !== source[key]) {
          changes[key] = { from: source[key], to: dto[key] };
          Object.assign(source, { [key]: dto[key] });
        }
      }

      if (Object.keys(changes).length === 0) {
        return source;
      }

      const updated = await manager.save(Source, source);

      await this.domainAudit.record(manager, {
        actorUserId,
        entityType: DomainAuditEntityType.Source,
        entityId: updated.id,
        action: DomainAuditAction.Update,
        changes,
      });

      return updated;
    });

    return SourceResponseDto.fromEntity(saved);
  }

  async remove(id: string, actorUserId: string): Promise<void> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const source = await manager.findOne(Source, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });

        if (!source) {
          throw new NotFoundException('Source not found');
        }

        await manager.remove(Source, source);

        await this.domainAudit.record(manager, {
          actorUserId,
          entityType: DomainAuditEntityType.Source,
          entityId: id,
          action: DomainAuditAction.Delete,
          changes: {
            title: source.title,
            sourceType: source.sourceType,
          },
        });
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === '23503'
      ) {
        throw new ConflictException(
          'Source is referenced by existing records and cannot be deleted',
        );
      }

      throw error;
    }
  }

  private async findEntity(id: string): Promise<Source> {
    const source = await this.sources.findOneBy({ id });

    if (!source) {
      throw new NotFoundException('Source not found');
    }

    return source;
  }

  private validateLocation(
    url: string | null | undefined,
    reference: string | null | undefined,
  ): void {
    if (!url && !reference) {
      throw new BadRequestException(
        'At least one of url or reference is required',
      );
    }
  }
}
