import { Injectable, signal, computed } from '@angular/core';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import { FirebaseService } from './firebase.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly currentUser = signal<User | null>(null);
  private readonly loading = signal(true);

  readonly user = this.currentUser.asReadonly();
  readonly isLoading = this.loading.asReadonly();
  readonly isAuthenticated = computed(() => !!this.currentUser());

  constructor(private fb: FirebaseService) {
    onAuthStateChanged(this.fb.auth, (user) => {
      this.currentUser.set(user);
      this.loading.set(false);
    });
  }

  async register(email: string, password: string): Promise<void> {
    await createUserWithEmailAndPassword(this.fb.auth, email, password);
  }

  async login(email: string, password: string): Promise<void> {
    await signInWithEmailAndPassword(this.fb.auth, email, password);
  }

  async logout(): Promise<void> {
    await signOut(this.fb.auth);
  }

  getUid(): string | null {
    return this.currentUser()?.uid ?? null;
  }
}
