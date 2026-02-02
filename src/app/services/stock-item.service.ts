import { Injectable, signal } from '@angular/core';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import { FirebaseService } from './firebase.service';
import { AuthService } from './auth.service';

export interface StockItem {
  id?: string;
  name: string;
  sku: string;
  packSize: string;
  userId: string;
}

@Injectable({ providedIn: 'root' })
export class StockItemService {
  readonly items = signal<StockItem[]>([]);
  private unsubscribe: Unsubscribe | null = null;

  constructor(
    private fb: FirebaseService,
    private auth: AuthService
  ) {}

  listenToItems(): void {
    this.stopListening();
    const uid = this.auth.getUid();
    if (!uid) return;

    const q = query(
      collection(this.fb.firestore, 'stockItems'),
      where('userId', '==', uid)
    );

    this.unsubscribe = onSnapshot(q, (snapshot) => {
      const items: StockItem[] = [];
      snapshot.forEach((d) => {
        items.push({ id: d.id, ...d.data() } as StockItem);
      });
      this.items.set(items);
    });
  }

  stopListening(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  }

  async addItem(item: Omit<StockItem, 'id' | 'userId'>): Promise<void> {
    const uid = this.auth.getUid();
    if (!uid) return;
    await addDoc(collection(this.fb.firestore, 'stockItems'), {
      ...item,
      userId: uid
    });
  }

  async updateItem(id: string, item: Partial<StockItem>): Promise<void> {
    await updateDoc(doc(this.fb.firestore, 'stockItems', id), item);
  }

  async deleteItem(id: string): Promise<void> {
    await deleteDoc(doc(this.fb.firestore, 'stockItems', id));
  }
}
