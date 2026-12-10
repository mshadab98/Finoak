import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';

/** Customer की transaction history। */
export class MyTransactionsQueryDto {
  @ApiPropertyOptional({ description: 'Only this account (must be yours)' })
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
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

/** Admin: सारे transactions के filters। */
export class AdminTransactionsQueryDto {
  @ApiPropertyOptional({ enum: ['DEPOSIT', 'TRANSFER', 'REVERSAL'] })
  @IsOptional()
  @IsIn(['DEPOSIT', 'TRANSFER', 'REVERSAL'])
  type?: string;

  @ApiPropertyOptional({ enum: ['COMPLETED', 'FAILED', 'REVERSED'] })
  @IsOptional()
  @IsIn(['COMPLETED', 'FAILED', 'REVERSED'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string;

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
