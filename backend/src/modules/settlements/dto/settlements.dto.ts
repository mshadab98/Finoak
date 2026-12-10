import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

function trim(params: { value: unknown }): unknown {
  if (typeof params.value === 'string') {
    return params.value.trim();
  }
  return params.value;
}

/** Admin: settlement के लिए merchant बनाओ (owner का KYC FULL होना चाहिए)। */
export class CreateMerchantDto {
  @ApiProperty()
  @IsUUID()
  ownerUserId: string;

  @ApiProperty({ example: 'Nukkad Retail Pvt Ltd (Sandbox)' })
  @Transform(trim)
  @IsString()
  @Length(2, 160)
  legalName: string;

  @ApiProperty({ example: 'Nukkad' })
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  displayName: string;

  @ApiProperty({ example: 200, description: 'Fee in basis points (200 = 2%), 0..1000' })
  @IsInt()
  @Min(0)
  @Max(1000)
  feeBps: number;
}

/** Manual settlement: cutoff से पहले की entries (default: आज 00:00 IST, यानी T+1)। */
export class RunSettlementDto {
  @ApiPropertyOptional({ example: '2026-12-10T00:00:00+05:30', description: 'Settle entries created before this time. Must not be in the future.' })
  @IsOptional()
  @IsISO8601({ strict: true })
  cutoff?: string;
}

export class ListSettlementsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  merchantId?: string;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'nextCursor from the previous page' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{10,200}$/)
  cursor?: string;
}

/** Merchant owner की settlements list (merchantId नहीं — हमेशा अपना)। */
export class MySettlementsQueryDto {
  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'nextCursor from the previous page' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{10,200}$/)
  cursor?: string;
}
