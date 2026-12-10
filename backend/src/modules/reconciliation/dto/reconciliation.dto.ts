import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

/** Mismatch resolve करते समय note ज़रूरी (क्या जाँचा, क्या किया)। */
export class ResolveRecordDto {
  @ApiProperty({ minLength: 5, maxLength: 500, example: 'Investigated: caused by test data, fixed via adjustment journal' })
  @Transform((params: { value: unknown }) => (typeof params.value === 'string' ? params.value.trim() : params.value))
  @IsString()
  @Length(5, 500)
  @Matches(/\S/)
  note: string;
}

export class ListRunsQueryDto {
  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: ['MATCHED', 'MISMATCH'] })
  @IsOptional()
  @IsIn(['MATCHED', 'MISMATCH'])
  status?: string;
}
