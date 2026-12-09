import { IsEnum, IsNumber, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import { SupplyCategory } from '../supply-category.enum';

export class CreateSupplyItemDto {
  @IsString() @MinLength(2) name: string;
  @IsEnum(SupplyCategory) category: SupplyCategory;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(10_000_000) unitPrice?: number;
}
