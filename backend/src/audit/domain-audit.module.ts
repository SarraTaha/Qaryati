import { Module } from '@nestjs/common';
import { DomainAuditService } from './domain-audit.service';

@Module({
  providers: [DomainAuditService],
  exports: [DomainAuditService],
})
export class DomainAuditModule {}
