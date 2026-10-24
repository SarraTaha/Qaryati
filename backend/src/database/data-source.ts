import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Role } from '../identity/entities/role.entity';
import { UserRole } from '../identity/entities/user-role.entity';
import { User } from '../identity/entities/user.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { AuditLog } from '../identity/entities/audit-log.entity';
import { Governorate } from '../governorates/entities/governorate.entity';
import { Village } from '../villages/entities/village.entity';
import { VillageAlternativeName } from '../villages/entities/village-alternative-name.entity';
import { PopulationRecord } from '../population/population-record.entity';
import { AgriculturalProduct } from '../agriculture/entities/agricultural-product.entity';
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
    Governorate,
    Village,
    VillageAlternativeName,
    PopulationRecord,
    AgriculturalProduct,
  ],
  migrations: [`${__dirname}/migrations/*{.ts,.js}`],
  synchronize: false,
});
