import {
  Body,
  Controller,
  Param,
  ParseEnumPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ErrorResponseDto } from '../common/dto/api-response.dto';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { RoleName } from '../identity/entities/role.entity';

import { VerificationService } from './verification.service';
import { VerificationStatus } from './verification-workflow';

enum VerificationResource {
  Population = 'population',
  History = 'history',
  Events = 'events',
  Heritage = 'heritage',
  Landmarks = 'landmarks',
}

class RejectVerificationDto {
  @ApiProperty({
    description: 'Reason for rejecting the record',
    example: 'The provided information needs additional evidence.',
    maxLength: 1000,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string;
}

class VerificationResponseDto {
  @ApiProperty({ example: '1', type: String })
  id!: string;

  @ApiProperty({ enum: VerificationStatus })
  status!: VerificationStatus;

  @ApiProperty({ example: '2', nullable: true, type: String })
  reviewedByUserId!: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'date-time' })
  reviewedAt!: Date | null;

  @ApiProperty({ nullable: true, type: String })
  rejectionReason!: string | null;
}

@ApiTags('verification')
@ApiBearerAuth()
@Controller('verification')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  @Post(':resource/:id/submit')
  @Roles(RoleName.Editor, RoleName.Admin)
  @ApiOperation({
    summary: 'Submit a draft record for review',
    description: 'DRAFT â†’ PENDING_REVIEW. EDITOR or ADMIN.',
  })
  @ApiParam({ name: 'resource', enum: VerificationResource })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Positive BIGINT record ID',
  })
  @ApiOkResponse({ type: VerificationResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  submit(
    @Param('resource', new ParseEnumPipe(VerificationResource))
    resource: VerificationResource,
    @Param('id', PositiveBigIntPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VerificationResponseDto> {
    return this.verificationService.transition(
      resource,
      id,
      'SUBMIT',
      user.sub,
      user.roles,
    );
  }

  @Post(':resource/:id/verify')
  @Roles(RoleName.Admin)
  @ApiOperation({
    summary: 'Verify a submitted record',
    description:
      'PENDING_REVIEW â†’ VERIFIED. ADMIN only. Requires a valid structured source.',
  })
  @ApiParam({ name: 'resource', enum: VerificationResource })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({ type: VerificationResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  verify(
    @Param('resource', new ParseEnumPipe(VerificationResource))
    resource: VerificationResource,
    @Param('id', PositiveBigIntPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VerificationResponseDto> {
    return this.verificationService.transition(
      resource,
      id,
      'VERIFY',
      user.sub,
      user.roles,
    );
  }

  @Post(':resource/:id/reject')
  @Roles(RoleName.Admin)
  @ApiOperation({
    summary: 'Reject a submitted record',
    description: 'PENDING_REVIEW â†’ REJECTED. ADMIN only.',
  })
  @ApiParam({ name: 'resource', enum: VerificationResource })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: RejectVerificationDto })
  @ApiOkResponse({ type: VerificationResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  reject(
    @Param('resource', new ParseEnumPipe(VerificationResource))
    resource: VerificationResource,
    @Param('id', PositiveBigIntPipe) id: string,
    @Body() dto: RejectVerificationDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VerificationResponseDto> {
    return this.verificationService.transition(
      resource,
      id,
      'REJECT',
      user.sub,
      user.roles,
      dto.reason,
    );
  }

  @Post(':resource/:id/revise')
  @Roles(RoleName.Editor, RoleName.Admin)
  @ApiOperation({
    summary: 'Return a rejected record to draft',
    description: 'REJECTED â†’ DRAFT. EDITOR or ADMIN.',
  })
  @ApiParam({ name: 'resource', enum: VerificationResource })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({ type: VerificationResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  revise(
    @Param('resource', new ParseEnumPipe(VerificationResource))
    resource: VerificationResource,
    @Param('id', PositiveBigIntPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VerificationResponseDto> {
    return this.verificationService.transition(
      resource,
      id,
      'REVISE',
      user.sub,
      user.roles,
    );
  }
}
