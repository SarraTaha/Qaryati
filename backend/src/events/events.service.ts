import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { VerificationStatus } from '../verification/verification-workflow';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { HistoricalEvent } from './entities/events.entity';
import { CreateHistoricalEventDto } from './dto/create-events.dto';

@Injectable()
export class HistoricalEventsService {
  constructor(
    @InjectRepository(HistoricalEvent)
    private readonly repository: Repository<HistoricalEvent>,
    private readonly villages: VillagesService,
  ) {}

  private async requireVillage(villageId: string): Promise<void> {
    if (!(await this.villages.existsById(villageId)))
      throw new NotFoundException('Village not found');
  }

  async create(
    villageId: string,
    dto: CreateHistoricalEventDto,
  ): Promise<HistoricalEvent> {
    await this.requireVillage(villageId);
    if (!dto.eventDate && dto.referenceYear == null && !dto.dateDescription)
      throw new BadRequestException(
        'An event date, reference year or date description is required',
      );
    if (dto.eventDate) {
      const dt = new Date(`${dto.eventDate}T00:00:00Z`);
      if (
        Number.isNaN(dt.getTime()) ||
        dt.toISOString().slice(0, 10) !== dto.eventDate
      )
        throw new BadRequestException('Invalid calendar date');
    }
    try {
      return await this.repository.save(
        this.repository.create({
          villageId,
          title: dto.title ?? null,
          description: dto.description ?? null,
          eventDate: dto.eventDate ?? null,
          referenceYear: dto.referenceYear ?? null,
          dateDescription: dto.dateDescription ?? null,
          sourceReference: dto.sourceReference ?? null,
          sourceId: dto.sourceId ?? null,
        }),
      );
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === '23503'
      ) {
        throw new NotFoundException(
          'Referenced source or village does not exist',
        );
      }
      throw error;
    }
  }

  async list(
    villageId: string,
    status?: VerificationStatus,
  ): Promise<HistoricalEvent[]> {
    await this.requireVillage(villageId);
    return this.repository.find({
      where: {
        villageId,
        ...(status !== undefined ? { verification: { status } } : {}),
      },
      order: { referenceYear: 'ASC', eventDate: 'ASC', id: 'ASC' },
    });
  }
}
