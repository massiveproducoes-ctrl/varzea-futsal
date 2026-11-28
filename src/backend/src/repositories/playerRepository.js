import { getSupabaseAdminClient } from '../config/supabase.js';
import {
  ensureUniqueSlug,
  getPaginationRange,
  mapSupabaseError,
  sanitizeSearchTerm,
} from './repositoryUtils.js';

const PLAYER_SELECT =
  '*, current_team:teams(id, name, short_name, slug, city, state_code, badge_url)';

export function createPlayerRepository(getClient = getSupabaseAdminClient) {
  return {
    async findMany({ stateCodes = null, search = '', page = 1, limit = 20 } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('players')
        .select(PLAYER_SELECT, { count: 'exact' })
        .order('nickname', { ascending: true })
        .order('city', { ascending: true });

      if (Array.isArray(stateCodes) && stateCodes.length > 0) {
        query = query.in('state_code', stateCodes);
      }

      const term = sanitizeSearchTerm(search);
      if (term) {
        query = query.or(
          `nickname.ilike.%${term}%,full_name.ilike.%${term}%,city.ilike.%${term}%`,
        );
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw mapSupabaseError(error, 'Erro ao listar jogadores.');

      return { items: data || [], total: count ?? (data || []).length };
    },

    async findById(id) {
      const client = getClient();
      const { data, error } = await client
        .from('players')
        .select(PLAYER_SELECT)
        .eq('id', id)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar jogador.');
      return data || null;
    },

    async findBySlug(slug) {
      const client = getClient();
      const { data, error } = await client
        .from('players')
        .select(PLAYER_SELECT)
        .eq('slug', slug)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar jogador.');
      return data || null;
    },

    async findByIds(ids) {
      if (!Array.isArray(ids) || ids.length === 0) return [];
      const client = getClient();
      const { data, error } = await client
        .from('players')
        .select(PLAYER_SELECT)
        .in('id', [...new Set(ids)]);

      if (error) throw mapSupabaseError(error, 'Erro ao buscar jogadores.');
      return data || [];
    },

    async findTrophyCabinetByPlayerId(playerId) {
      const client = getClient();
      const { data, error } = await client
        .from('v_player_trophy_cabinet')
        .select('*')
        .eq('player_id', playerId)
        .order('end_date', { ascending: false, nullsFirst: false });

      if (error) throw mapSupabaseError(error, 'Erro ao consultar estante de troféus.');
      return data || [];
    },

    async findTrophiesByPlayerIds(playerIds) {
      if (!Array.isArray(playerIds) || playerIds.length === 0) return [];
      const client = getClient();
      const { data, error } = await client
        .from('v_player_trophy_cabinet')
        .select('player_id, trophy_type')
        .in('player_id', [...new Set(playerIds)]);

      if (error) throw mapSupabaseError(error, 'Erro ao consultar resumo de troféus.');
      return data || [];
    },

    async create(payload) {
      const client = getClient();
      const slug = await ensureUniqueSlug(
        client,
        'players',
        `${payload.nickname}-${payload.city}-${payload.state_code}`,
      );

      const { data, error } = await client
        .from('players')
        .insert({ ...payload, slug })
        .select(PLAYER_SELECT)
        .single();

      if (error) throw mapSupabaseError(error, 'Erro ao cadastrar jogador.');
      return data;
    },

    async update(id, payload) {
      const client = getClient();
      const updateData = { ...payload };

      if (payload.nickname || payload.city || payload.state_code) {
        const current = await this.findById(id);
        if (!current) return null;
        updateData.slug = await ensureUniqueSlug(
          client,
          'players',
          `${payload.nickname ?? current.nickname}-${payload.city ?? current.city}-${payload.state_code ?? current.state_code}`,
          id,
        );
      }

      const { data, error } = await client
        .from('players')
        .update(updateData)
        .eq('id', id)
        .select(PLAYER_SELECT)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao atualizar jogador.');
      return data || null;
    },

    async remove(id) {
      const client = getClient();
      const { data, error } = await client
        .from('players')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao remover jogador.');
      return Boolean(data);
    },

    async count() {
      const client = getClient();
      const { count, error } = await client
        .from('players')
        .select('id', { count: 'exact', head: true });

      if (error) throw mapSupabaseError(error, 'Erro ao contar jogadores.');
      return count ?? 0;
    },
  };
}

export const playerRepository = createPlayerRepository();
