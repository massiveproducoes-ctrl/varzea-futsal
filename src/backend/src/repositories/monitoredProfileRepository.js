import { getSupabaseAdminClient } from '../config/supabase.js';
import { mapSupabaseError } from './repositoryUtils.js';

export function createMonitoredProfileRepository(getClient = getSupabaseAdminClient) {
  return {
    async findAll() {
      const client = getClient();
      const { data, error } = await client
        .from('monitored_profiles')
        .select('*')
        .order('is_active', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        throw mapSupabaseError(error, 'Erro ao listar perfis monitorados.');
      }
      return data || [];
    },

    async findActive() {
      const client = getClient();
      const { data, error } = await client
        .from('monitored_profiles')
        .select('*')
        .eq('is_active', true)
        .order('last_checked_at', { ascending: true, nullsFirst: true });

      if (error) {
        throw mapSupabaseError(error, 'Erro ao buscar perfis ativos do radar.');
      }
      return data || [];
    },

    async findById(id) {
      const client = getClient();
      const { data, error } = await client
        .from('monitored_profiles')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) {
        throw mapSupabaseError(error, 'Erro ao buscar perfil monitorado.');
      }
      return data || null;
    },

    async create(payload) {
      const client = getClient();
      const { data, error } = await client
        .from('monitored_profiles')
        .insert(payload)
        .select('*')
        .single();

      if (error) {
        throw mapSupabaseError(error, 'Erro ao cadastrar perfil monitorado.');
      }
      return data;
    },

    async update(id, patch) {
      const client = getClient();
      const { data, error } = await client
        .from('monitored_profiles')
        .update(patch)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) {
        throw mapSupabaseError(error, 'Erro ao atualizar perfil monitorado.');
      }
      return data || null;
    },

    async remove(id) {
      const client = getClient();
      const { data, error } = await client
        .from('monitored_profiles')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) {
        throw mapSupabaseError(error, 'Erro ao remover perfil monitorado.');
      }
      return Boolean(data);
    },
  };
}

export const monitoredProfileRepository = createMonitoredProfileRepository();
