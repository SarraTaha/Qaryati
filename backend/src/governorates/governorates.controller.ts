import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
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
import { ErrorResponseDto } from '../common/dto/api-response.dto';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { RoleName } from '../identity/entities/role.entity';
import { GovernorateResponseDto } from './dto/governorate-response.dto';
import { GovernoratesService } from './governorates.service';

@ApiTags('governorates')
@ApiBearerAuth()
@Controller('governorates')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
@ApiUnauthorizedResponse({
  type: ErrorResponseDto,
  description: 'Missing, invalid, or disabled access token.',
})
@ApiForbiddenResponse({
  type: ErrorResponseDto,
  description: 'Authenticated user has no valid role.',
})
export class GovernoratesController {
  constructor(private readonly governoratesService: GovernoratesService) {}

  @Get()
  @ApiOperation({
    summary: 'List governorates',
    description:
      'Returns all governorates ordered by English name. Roles: ADMIN, EDITOR, VIEWER.',
  })
  @ApiOkResponse({ type: GovernorateResponseDto, isArray: true })
  findAll(): Promise<GovernorateResponseDto[]> {
    return this.governoratesService.findAll();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a governorate by ID',
    description: 'Roles: ADMIN, EDITOR, VIEWER.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Positive BIGINT identifier, sent as a string.',
    example: '11',
  })
  @ApiOkResponse({ type: GovernorateResponseDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'id is not a valid positive BIGINT string.',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Governorate does not exist.',
  })
  findOne(
    @Param('id', PositiveBigIntPipe) id: string,
  ): Promise<GovernorateResponseDto> {
    return this.governoratesService.findOne(id);
  }
}
