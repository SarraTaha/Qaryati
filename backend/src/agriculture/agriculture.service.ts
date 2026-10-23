
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { CreateAgriculturalProductDto } from './dto/create-agricultural-product.dto';
import { AgriculturalProduct } from './entities/agricultural-product.entity';

@Injectable()
export class AgricultureService {
  constructor(
    @InjectRepository(AgriculturalProduct)
    private readonly products: Repository<AgriculturalProduct>,
    private readonly villagesService: VillagesService,
  ) {}

  async create(
    villageId: string,
    dto: CreateAgriculturalProductDto,
  ): Promise<AgriculturalProduct> {
    await this.checkVillageExists(villageId);

    const product = this.products.create({
      villageId,
      nameAr: dto.nameAr,
      nameEn: dto.nameEn ?? null,
      description: dto.description ?? null,
      sourceReference: dto.sourceReference ?? null,
    });

    return this.products.save(product);
  }

  async findByVillage(villageId: string): Promise<AgriculturalProduct[]> {
    await this.checkVillageExists(villageId);

    return this.products.find({
      where: { villageId },
      order: { id: 'ASC' },
    });
  }

  private async checkVillageExists(villageId: string): Promise<void> {
    const exists = await this.villagesService.existsById(villageId);

    if (!exists) {
      throw new NotFoundException(
        `Village with id ${villageId} was not found`,
      );
    }
  }
}
