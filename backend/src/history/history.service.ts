import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { VillageHistory } from './entities/village-history.entity';
import { UpsertVillageHistoryDto } from './dto/upsert-village-history.dto';
@Injectable()
export class HistoryService {
  constructor(
    @InjectRepository(VillageHistory)
    private readonly histories: Repository<VillageHistory>,
    private readonly villages: VillagesService,
  ) {}
  private async checkVillage(villageId: string): Promise<void> {
    if (!(await this.villages.existsById(villageId)))
      throw new NotFoundException('Village not found');
  }
  async get(villageId: string): Promise<VillageHistory> {
    await this.checkVillage(villageId);
    const record = await this.histories.findOneBy({ villageId });
    if (!record)
      throw new NotFoundException('No historical overview for this village');
    return record;
  }
  async put(
    villageId: string,
    dto: UpsertVillageHistoryDto,
  ): Promise<VillageHistory> {
    await this.checkVillage(villageId);
    const existing = await this.histories.findOneBy({ villageId });
    // Overwriting an existing overview is intentionally disallowed: no revision history yet.
    if (existing)
      throw new ConflictException(
        'Historical overview exists; replacing sourced history requires a revision workflow',
      );
    return this.histories.save(
      this.histories.create({
        villageId,
        overview: dto.overview,
        sourceReference: dto.sourceReference,
      }),
    );
  }
}
