import { getSupabaseAdminClient } from '../config/supabase.js';
import {
  ensureUniqueSlug,
  getPaginationRange,
  mapSupabaseError,
  sanitizeSearchTerm,
} from './repositoryUtils.js';

export function createCreatorRepository(getClient = getSupabaseAdminClient) {
  return {
    async findMany({
      stateCodes = null,
      role = null,
      search = '',
      page = 1,
      limit = 20,
    } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('creators')
        .select('*', { count: 'exact' })
        .order('is_featured', { ascending: false })
        .order('name', { ascending: true });

      if (Array.isArray(stateCodes) && stateCodes.length > 0) {
        query = query.in('state_code', stateCodes);
      }

      if (role) {
        query = query.eq('role', role);
      }

      const term = sanitizeSearchTerm(search);
      if (term) {
        query = query.or(
          `name.ilike.%${term}%,handle.ilike.%${term}%,city.ilike.%${term}%`,
        );
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw mapSupabaseError(error, 'Erro ao listar criadores e canais.');

      return { items: data || [], total: count ?? (data || []).length };
    },

    async findAllForHome() {
      const client = getClient();
      const { data, error } = await client
        .from('creators')
        .select('*')
        .order('is_featured', { ascending: false })
        .order('name', { ascending: true });

      if (error) throw mapSupabaseError(error, 'Erro ao listar criadores da Home.');
      return data || [];
    },

    async findById(id) {
      const client = getClient();
      const { data, error } = await client
        .from('creators')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar criador.');
      return data || null;
    },

    async findBySlug(slug) {
      const client = getClient();
      const { data, error } = await client
        .from('creators')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar criador.');
      return data || null;
    },

    async findByIds(ids) {
      if (!Array.isArray(ids) || ids.length === 0) return [];
      const client = getClient();
      const { data, error } = await client
        .from('creators')
        .select('*')
        .in('id', [...new Set(ids)]);

      if (error) throw mapSupabaseError(error, 'Erro ao buscar criadores.');
      return data || [];
    },

    async create(payload) {
      const client = getClient();
      const slug = await ensureUniqueSlug(client, 'creators', payload.name);

      const { data, error } = await client
        .from('creators')
        .insert({ ...payload, slug })
        .select('*')
        .single();

      if (error) throw mapSupabaseError(error, 'Erro ao cadastrar criador ou canal.');
      return data;
    },

    async update(id, payload) {
      const client = getClient();
      const updateData = { ...payload };

      if (payload.name) {
        updateData.slug = await ensureUniqueSlug(client, 'creators', payload.name, id);
      }

      const { data, error } = await client
        .from('creators')
        .update(updateData)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao atualizar criador ou canal.');
      return data || null;
    },

    async remove(id) {
      const client = getClient();
      const { data, error } = await client
        .from('creators')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao remover criador ou canal.');
      return Boolean(data);
    },

    async count() {
      const client = getClient();
      const { count, error } = await client
        .from('creators')
        .select('id', { count: 'exact', head: true });

      if (error) throw mapSupabaseError(error, 'Erro ao contar criadores.');
      return count ?? 0;
    },
  };
}

export const creatorRepository = createCreatorRepository();
