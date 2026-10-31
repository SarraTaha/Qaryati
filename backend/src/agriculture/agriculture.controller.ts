import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { RoleName } from '../identity/entities/role.entity';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { ErrorResponseDto } from '../common/dto/api-response.dto';

import { CreateAgriculturalProductDto } from './dto/create-agricultural-product.dto';
import { AgriculturalProduct } from './entities/agricultural-product.entity';
import { AgricultureService } from './agriculture.service';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

@ApiTags('agriculture')
@ApiBearerAuth()
@Controller('villages/:villageId/agricultural-products')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiUnauthorizedResponse({
  type: ErrorResponseDto,
  description: 'Authentication required.',
})
export class AgricultureController {
  constructor(private readonly agricultureService: AgricultureService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({
    summary: 'Add an agricultural product for a village',
  })
  @ApiParam({
    name: 'villageId',
    type: String,
    example: '1',
    description: 'Positive BIGINT village identifier',
  })
  @ApiBody({ type: CreateAgriculturalProductDto })
  @ApiCreatedResponse({ type: AgriculturalProduct })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid input data or village ID.',
  })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'ADMIN or EDITOR role required.',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Village does not exist.',
  })
  create(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Body() dto: CreateAgriculturalProductDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AgriculturalProduct> {
    return this.agricultureService.create(villageId, dto, user.sub);
  }

  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'Get agricultural products for a village',
  })
  @ApiParam({
    name: 'villageId',
    type: String,
    example: '1',
    description: 'Positive BIGINT village identifier',
  })
  @ApiOkResponse({
    type: AgriculturalProduct,
    isArray: true,
  })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid village ID.',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Village does not exist.',
  })
  findByVillage(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
  ): Promise<AgriculturalProduct[]> {
    return this.agricultureService.findByVillage(villageId);
  }
}
