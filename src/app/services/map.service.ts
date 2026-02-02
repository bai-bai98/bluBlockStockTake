import { Injectable, signal } from '@angular/core';
import {
  collection,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import {
  ref,
  uploadBytes,
  getDownloadURL
} from 'firebase/storage';
import { FirebaseService } from './firebase.service';
import { AuthService } from './auth.service';

export interface Point {
  x: number;
  y: number;
}

export interface MapShape {
  id: string;
  type: 'rectangle' | 'polygon';
  points: Point[];
  label: string;
  color: string;
}

export interface MapData {
  imageUrl: string;
  shapes: MapShape[];
  imageWidth: number;
  imageHeight: number;
}

@Injectable({ providedIn: 'root' })
export class MapService {
  readonly mapData = signal<MapData | null>(null);
  readonly loading = signal(false);
  private unsubscribe: Unsubscribe | null = null;

  constructor(
    private fb: FirebaseService,
    private auth: AuthService
  ) {}

  listenToMap(): void {
    this.stopListening();
    const uid = this.auth.getUid();
    if (!uid) return;

    const docRef = doc(this.fb.firestore, 'maps', uid);
    this.unsubscribe = onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        this.mapData.set(snap.data() as MapData);
      } else {
        this.mapData.set(null);
      }
    });
  }

  stopListening(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  }

  async uploadMapImage(file: File): Promise<string> {
    const uid = this.auth.getUid();
    if (!uid) throw new Error('Not authenticated');

    this.loading.set(true);
    try {
      const storageRef = ref(this.fb.storage, `maps/${uid}/${file.name}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      return url;
    } finally {
      this.loading.set(false);
    }
  }

  async saveMap(data: MapData): Promise<void> {
    const uid = this.auth.getUid();
    if (!uid) throw new Error('Not authenticated');

    const docRef = doc(this.fb.firestore, 'maps', uid);
    await setDoc(docRef, data);
  }

  async loadMap(): Promise<MapData | null> {
    const uid = this.auth.getUid();
    if (!uid) return null;

    const docRef = doc(this.fb.firestore, 'maps', uid);
    const snap = await getDoc(docRef);
    return snap.exists() ? (snap.data() as MapData) : null;
  }
}
