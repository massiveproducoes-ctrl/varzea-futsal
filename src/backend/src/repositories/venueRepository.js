import { getSupabaseAdminClient } from '../config/supabase.js';
import {
  ensureUniqueSlug,
  getPaginationRange,
  mapSupabaseError,
  sanitizeSearchTerm,
} from './repositoryUtils.js';

export function createVenueRepository(getClient = getSupabaseAdminClient) {
  return {
    async findMany({ stateCodes = null, search = '', page = 1, limit = 20 } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('venues')
        .select('*', { count: 'exact' })
        .order('name', { ascending: true });

      if (Array.isArray(stateCodes) && stateCodes.length > 0) {
        query = query.in('state_code', stateCodes);
      }

      const term = sanitizeSearchTerm(search);
      if (term) {
        query = query.or(
          `name.ilike.%${term}%,city.ilike.%${term}%,neighborhood.ilike.%${term}%`,
        );
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw mapSupabaseError(error, 'Erro ao listar ginásios.');

      return { items: data || [], total: count ?? (data || []).length };
    },

    async findById(id) {
      const client = getClient();
      const { data, error } = await client
        .from('venues')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar ginásio.');
      return data || null;
    },

    async findBySlug(slug) {
      const client = getClient();
      const { data, error } = await client
        .from('venues')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar ginásio.');
      return data || null;
    },

    async findByIds(ids) {
      if (!Array.isArray(ids) || ids.length === 0) return [];
      const client = getClient();
      const { data, error } = await client
        .from('venues')
        .select('*')
        .in('id', [...new Set(ids)]);

      if (error) throw mapSupabaseError(error, 'Erro ao buscar ginásios.');
      return data || [];
    },

    async create(payload) {
      const client = getClient();
      const slug = await ensureUniqueSlug(
        client,
        'venues',
        `${payload.name}-${payload.city}-${payload.state_code}`,
      );

      const { data, error } = await client
        .from('venues')
        .insert({ ...payload, slug })
        .select('*')
        .single();

      if (error) throw mapSupabaseError(error, 'Erro ao cadastrar ginásio.');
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
          'venues',
          `${payload.name ?? current.name}-${payload.city ?? current.city}-${payload.state_code ?? current.state_code}`,
          id,
        );
      }

      const { data, error } = await client
        .from('venues')
        .update(updateData)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao atualizar ginásio.');
      return data || null;
    },

    async remove(id) {
      const client = getClient();
      const { data, error } = await client
        .from('venues')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao remover ginásio.');
      return Boolean(data);
    },

    async count() {
      const client = getClient();
      const { count, error } = await client
        .from('venues')
        .select('id', { count: 'exact', head: true });

      if (error) throw mapSupabaseError(error, 'Erro ao contar ginásios.');
      return count ?? 0;
    },
  };
}

export const venueRepository = createVenueRepository();
