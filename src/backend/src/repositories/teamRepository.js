import { getSupabaseAdminClient } from '../config/supabase.js';
import {
  ensureUniqueSlug,
  getPaginationRange,
  mapSupabaseError,
  sanitizeSearchTerm,
} from './repositoryUtils.js';

export function createTeamRepository(getClient = getSupabaseAdminClient) {
  return {
    async findMany({ stateCodes = null, search = '', page = 1, limit = 50 } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('teams')
        .select('*', { count: 'exact' })
        .order('name', { ascending: true });

      if (Array.isArray(stateCodes) && stateCodes.length > 0) {
        query = query.in('state_code', stateCodes);
      }

      const term = sanitizeSearchTerm(search);
      if (term) {
        query = query.or(
          `name.ilike.%${term}%,short_name.ilike.%${term}%,city.ilike.%${term}%`,
        );
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw mapSupabaseError(error, 'Erro ao listar equipes.');

      return { items: data || [], total: count ?? (data || []).length };
    },

    async findById(id) {
      const client = getClient();
      const { data, error } = await client
        .from('teams')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar equipe.');
      return data || null;
    },

    async findBySlug(slug) {
      const client = getClient();
      const { data, error } = await client
        .from('teams')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar equipe.');
      return data || null;
    },

    async findByIds(ids) {
      if (!Array.isArray(ids) || ids.length === 0) return [];
      const client = getClient();
      const { data, error } = await client
        .from('teams')
        .select('*')
        .in('id', [...new Set(ids)]);

      if (error) throw mapSupabaseError(error, 'Erro ao buscar equipes.');
      return data || [];
    },

    async create(payload) {
      const client = getClient();
      const slug = await ensureUniqueSlug(
        client,
        'teams',
        `${payload.name}-${payload.city}-${payload.state_code}`,
      );

      const { data, error } = await client
        .from('teams')
        .insert({ ...payload, slug })
        .select('*')
        .single();

      if (error) throw mapSupabaseError(error, 'Erro ao cadastrar equipe.');
      return data;
    },

    async update(id, payload) {
      const client = getClient();
      const updateData = { ...payload };

      if (payload.name || payload.city || payload.state_code) {
        const current = await this.findById(id);
        if (!current) return null;
        updateData.slug = await ensureUniqueSlug(
          client,
          'teams',
          `${payload.name ?? current.name}-${payload.city ?? current.city}-${payload.state_code ?? current.state_code}`,
          id,
        );
      }

      const { data, error } = await client
        .from('teams')
        .update(updateData)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao atualizar equipe.');
      return data || null;
    },

    async remove(id) {
      const client = getClient();
      const { data, error } = await client
        .from('teams')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao remover equipe.');
      return Boolean(data);
    },

    async count() {
      const client = getClient();
      const { count, error } = await client
        .from('teams')
        .select('id', { count: 'exact', head: true });

      if (error) throw mapSupabaseError(error, 'Erro ao contar equipes.');
      return count ?? 0;
    },
  };
}

export const teamRepository = createTeamRepository();
