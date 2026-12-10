import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

/** Ledger accounts की list के filters। */
export class ListLedgerAccountsQueryDto {
  @ApiPropertyOptional({ enum: ['ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE', 'EQUITY'] })
  @IsOptional()
  @IsIn(['ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE', 'EQUITY'])
  type?: string;

  @ApiPropertyOptional({ description: 'true = only customer accounts, false = only system accounts' })
  @IsOptional()
  @IsIn(['true', 'false'])
  customer?: string;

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

/** पन्ने वाली query (limit + cursor)। */
export class PageQueryDto {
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
