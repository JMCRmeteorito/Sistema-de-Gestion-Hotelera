import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class SetStockDto {
  @IsInt() @Min(0) @Max(100_000) quantity: number;
  @IsOptional() @IsInt() @Min(0) @Max(100_000) minQuantity?: number;
}
