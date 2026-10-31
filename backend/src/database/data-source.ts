import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Role } from '../identity/entities/role.entity';
import { UserRole } from '../identity/entities/user-role.entity';
import { User } from '../identity/entities/user.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { AuditLog } from '../identity/entities/audit-log.entity';
import { DomainAuditLog } from '../audit/entities/domain-audit-log.entity';
import { Governorate } from '../governorates/entities/governorate.entity';
import { Village } from '../villages/entities/village.entity';
import { VillageAlternativeName } from '../villages/entities/village-alternative-name.entity';
import { PopulationRecord } from '../population/population-record.entity';
import { Source } from '../sources/entities/source.entity';
import { AgriculturalProduct } from '../agriculture/entities/agricultural-product.entity';
import { VillageHistory } from '../history/entities/village-history.entity';
import { HistoricalEvent } from '../events/entities/events.entity';
import { Landmark } from '../landmarks/entities/landmarks.entity';
import { CulturalHeritage } from '../heritage/entities/heritage.entity';
import { EconomicActivity } from '../economy/entities/economic-activity.entity';
import { CommunityFacility } from '../facilities/entities/community-facility.entity';
import { VillageRelationship } from '../village-relationships/entities/village-relationship.entity';
import { PopulationConflict } from '../conflicts/entities/population-conflict.entity';
import { PopulationConflictClaim } from '../conflicts/entities/population-conflict-claim.entity';

export default new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST ?? 'localhost',
  port: Number(process.env.DATABASE_PORT ?? 5432),
  database: process.env.DATABASE_NAME ?? 'qaryati',
  username: process.env.DATABASE_USER ?? 'qaryati',
  password: process.env.DATABASE_PASSWORD ?? 'change-me',
  entities: [
    User,
    Role,
    UserRole,
    RefreshToken,
    AuditLog,
    DomainAuditLog,
    Governorate,
    Village,
    VillageAlternativeName,
    PopulationRecord,
    Source,
    AgriculturalProduct,
    VillageHistory,
    HistoricalEvent,
    Landmark,
    CulturalHeritage,
    EconomicActivity,
    CommunityFacility,
    VillageRelationship,
    PopulationConflict,
    PopulationConflictClaim,
  ],
  migrations: [`${__dirname}/migrations/*{.ts,.js}`],
  synchronize: false,
});
