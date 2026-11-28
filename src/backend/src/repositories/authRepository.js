import {
  getSupabaseAdminClient,
  getSupabaseAuthClient,
} from '../config/supabase.js';

export function createAuthRepository({
  getAdminClient = getSupabaseAdminClient,
  getAuthClient = getSupabaseAuthClient,
} = {}) {
  return {
    async signInWithPassword({ email, password }) {
      const client = getAuthClient();
      const { data, error } = await client.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data?.user || !data?.session) {
        return null;
      }

      return {
        user: data.user,
        session: data.session,
      };
    },

    async getUserByToken(accessToken) {
      const client = getAdminClient();
      const { data, error } = await client.auth.getUser(accessToken);

      if (error || !data?.user) {
        return null;
      }

      return data.user;
    },

    async signOutByToken(accessToken) {
      const client = getAdminClient();
      if (typeof client.auth?.admin?.signOut === 'function') {
        await client.auth.admin.signOut(accessToken);
      }
      return true;
    },
  };
}

export const authRepository = createAuthRepository();
