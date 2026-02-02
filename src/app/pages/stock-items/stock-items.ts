import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StockItemService, StockItem } from '../../services/stock-item.service';

@Component({
  selector: 'app-stock-items',
  imports: [FormsModule],
  templateUrl: './stock-items.html',
  styleUrl: './stock-items.scss'
})
export class StockItems implements OnInit, OnDestroy {
  name = signal('');
  sku = signal('');
  packSize = signal('');
  editingId = signal<string | null>(null);
  error = signal('');

  constructor(readonly stockService: StockItemService) {}

  ngOnInit(): void {
    this.stockService.listenToItems();
  }

  ngOnDestroy(): void {
    this.stockService.stopListening();
  }

  async addItem(): Promise<void> {
    if (!this.name() || !this.sku() || !this.packSize()) {
      this.error.set('All fields are required');
      return;
    }
    this.error.set('');
    try {
      await this.stockService.addItem({
        name: this.name(),
        sku: this.sku(),
        packSize: this.packSize()
      });
      this.clearForm();
    } catch (e: any) {
      this.error.set(e.message ?? 'Failed to add item');
    }
  }

  editItem(item: StockItem): void {
    this.editingId.set(item.id!);
    this.name.set(item.name);
    this.sku.set(item.sku);
    this.packSize.set(item.packSize);
  }

  async saveEdit(): Promise<void> {
    const id = this.editingId();
    if (!id) return;

    if (!this.name() || !this.sku() || !this.packSize()) {
      this.error.set('All fields are required');
      return;
    }
    this.error.set('');
    try {
      await this.stockService.updateItem(id, {
        name: this.name(),
        sku: this.sku(),
        packSize: this.packSize()
      });
      this.clearForm();
    } catch (e: any) {
      this.error.set(e.message ?? 'Failed to update item');
    }
  }

  cancelEdit(): void {
    this.clearForm();
  }

  async deleteItem(id: string): Promise<void> {
    try {
      await this.stockService.deleteItem(id);
    } catch (e: any) {
      this.error.set(e.message ?? 'Failed to delete item');
    }
  }

  private clearForm(): void {
    this.name.set('');
    this.sku.set('');
    this.packSize.set('');
    this.editingId.set(null);
    this.error.set('');
  }
}
