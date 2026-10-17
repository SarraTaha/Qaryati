import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GovernorateResponseDto } from './dto/governorate-response.dto';
import { Governorate } from './entities/governorate.entity';

@Injectable()
export class GovernoratesService {
  constructor(
    @InjectRepository(Governorate)
    private readonly governorates: Repository<Governorate>,
  ) {}

  async findAll(): Promise<GovernorateResponseDto[]> {
    const rows = await this.governorates.find({ order: { nameEn: 'ASC' } });
    return rows.map((row) => GovernorateResponseDto.fromEntity(row));
  }

  async findOne(id: string): Promise<GovernorateResponseDto> {
    const row = await this.governorates.findOneBy({ id });
    if (!row) {
      throw new NotFoundException(`Governorate with id ${id} was not found`);
    }
    return GovernorateResponseDto.fromEntity(row);
  }

  /**
   * Public method used by other modules (for example VillagesModule) to check
   * a reference without reaching into this module's repository.
   */
  async existsById(id: string): Promise<boolean> {
    return this.governorates.existsBy({ id });
  }
}
