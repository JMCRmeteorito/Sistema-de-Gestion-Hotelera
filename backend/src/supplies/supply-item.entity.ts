import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { numericTransformer } from '../database/transformers';
import { SupplyCategory } from './supply-category.enum';

/** Artículo del catálogo de dotación (toalla, kit de aseo, bebida del minibar...). */
@Entity('supply_items')
export class SupplyItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 80, unique: true })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  category: SupplyCategory;

  /** Precio de venta. Solo aplica al minibar; en el resto de categorías es 0. */
  @Column({
    name: 'unit_price',
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  unitPrice: number;
}
