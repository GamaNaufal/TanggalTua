import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Profile } from "@/lib/domain/types";
import type { AuthRepository, MyContributions } from "@/lib/repositories/interfaces";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  isAuthSessionMissingError,
  mapMyContributions,
  mapProfileRow,
  toIndonesianError,
  type RawMyContributionsRow,
  type RawProfileRow,
  type SupabaseClientProvider,
} from "./mappers";

const PROFILE_COLUMNS = "id, role, is_banned, created_at";

async function fetchProfileForUser(
  client: SupabaseClient,
  user: Pick<User, "id" | "email">,
): Promise<Profile> {
  const { data, error } = await client
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    throw toIndonesianError(error, "Gagal memuat profil pengguna.");
  }

  if (!data) {
    throw new Error(
      "Profil pengguna tidak ditemukan. Silakan masuk ulang atau hubungi admin.",
    );
  }

  return mapProfileRow(data as RawProfileRow, user.email ?? "");
}

function serializeProfileSnapshot(profile: Profile | null): string {
  if (!profile) {
    return "null";
  }
  return `${profile.id}|${profile.email}|${profile.role}|${profile.isBanned}`;
}

export function createSupabaseAuthRepository(
  getClient: SupabaseClientProvider = getSupabaseClient,
): AuthRepository {
  return {
    async getSession(): Promise<Profile | null> {
      const client = getClient();
      const { data, error } = await client.auth.getUser();

      if (error) {
        if (isAuthSessionMissingError(error)) {
          return null;
        }
        throw toIndonesianError(error, "Gagal memuat sesi pengguna.");
      }

      if (!data.user) {
        return null;
      }

      return fetchProfileForUser(client, data.user);
    },

    async signUp(input): Promise<Profile> {
      const client = getClient();
      const email = input.email.trim().toLowerCase();
      const captchaToken = input.captchaToken?.trim();

      const { data, error } = await client.auth.signUp({
        email,
        password: input.password,
        ...(captchaToken ? { options: { captchaToken } } : {}),
      });

      if (error) {
        throw toIndonesianError(error, "Gagal mendaftarkan akun baru.");
      }

      if (!data.user) {
        throw new Error("Pendaftaran gagal. Data pengguna tidak ditemukan.");
      }

      if (!data.session) {
        throw new Error(
          'Pendaftaran berhasil dibuat, tetapi sesi login belum aktif. Nonaktifkan opsi "Confirm email" di pengaturan Supabase Auth agar akun langsung bisa digunakan.',
        );
      }

      return fetchProfileForUser(client, data.user);
    },

    async signIn(input): Promise<Profile> {
      const client = getClient();
      const email = input.email.trim().toLowerCase();
      const captchaToken = input.captchaToken?.trim();

      const { data, error } = await client.auth.signInWithPassword({
        email,
        password: input.password,
        ...(captchaToken ? { options: { captchaToken } } : {}),
      });

      if (error) {
        throw toIndonesianError(error, "Gagal masuk ke akun.");
      }

      if (!data.user) {
        throw new Error("Gagal masuk. Data pengguna tidak ditemukan.");
      }

      return fetchProfileForUser(client, data.user);
    },

    async signOut(): Promise<void> {
      const client = getClient();
      const { error } = await client.auth.signOut();
      if (error) {
        throw toIndonesianError(error, "Gagal keluar dari akun.");
      }
    },

    async getMyContributions(): Promise<MyContributions> {
      const client = getClient();
      const { data: userData, error: userError } = await client.auth.getUser();

      if (userError) {
        if (isAuthSessionMissingError(userError)) {
          return { prices: [], reviews: [], suggestedPlaces: [] };
        }
        throw toIndonesianError(
          userError,
          "Gagal memverifikasi sesi pengguna.",
        );
      }

      if (!userData.user) {
        return { prices: [], reviews: [], suggestedPlaces: [] };
      }

      const { data, error } = await client.rpc("rpc_get_my_contributions");
      if (error) {
        throw toIndonesianError(error, "Gagal memuat riwayat kontribusi.");
      }

      return mapMyContributions(data as RawMyContributionsRow | null);
    },

    subscribe(listener: () => void): () => void {
      const client = getClient();
      let active = true;
      let eventSeq = 0;
      let lastSnapshot: string | undefined;

      const { data } = client.auth.onAuthStateChange((_event, session) => {
        if (!active) {
          return;
        }
        const seq = ++eventSeq;
        const user = session?.user
          ? { id: session.user.id, email: session.user.email }
          : null;

        // Defer profile query outside the auth event callback to avoid GoTrue lock deadlocks.
        queueMicrotask(() => {
          if (!active || seq !== eventSeq) {
            return;
          }
          void (async () => {
            try {
              const profile = user
                ? await fetchProfileForUser(client, user)
                : null;
              if (!active || seq !== eventSeq) {
                return;
              }
              const snapshot = serializeProfileSnapshot(profile);
              if (snapshot === lastSnapshot) {
                return;
              }
              lastSnapshot = snapshot;
              listener();
            } catch {
              // Transient profile errors during auth transitions are skipped to prevent refresh loops.
            }
          })();
        });
      });

      return () => {
        active = false;
        data.subscription.unsubscribe();
      };
    },
  };
}
