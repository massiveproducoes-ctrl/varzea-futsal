import { getSupabaseAdminClient } from '../config/supabase.js';
import { getPaginationRange, mapSupabaseError } from './repositoryUtils.js';

const MOMENT_SELECT = `
  *,
  creator:creators(id, name, slug, handle, role, city, state_code, avatar_url, external_url),
  tournament:tournaments(id, name, edition, slug, city, state_code),
  player:players(id, nickname, full_name, slug, city, state_code, avatar_url)
`;

export function createMomentRepository(getClient = getSupabaseAdminClient) {
  return {
    async findMany({
      category = null,
      stateCodes = null,
      creatorId = null,
      tournamentId = null,
      matchId = null,
      playerId = null,
      onlyAvailable = true,
      page = 1,
      limit = 24,
    } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('moments')
        .select(MOMENT_SELECT, { count: 'exact' })
        .order('is_featured', { ascending: false })
        .order('published_at', { ascending: false });

      if (onlyAvailable) {
        query = query.eq('is_available', true);
      }

      if (category && category !== 'all') {
        query = query.eq('category', category);
      }

      if (Array.isArray(stateCodes) && stateCodes.length > 0) {
        query = query.in('state_code', stateCodes);
      }

      if (creatorId) {
        query = query.eq('creator_id', creatorId);
      }

      if (tournamentId) {
        query = query.eq('tournament_id', tournamentId);
      }

      if (matchId) {
        query = query.eq('match_id', matchId);
      }

      if (playerId) {
        query = query.eq('player_id', playerId);
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw mapSupabaseError(error, 'Erro ao listar vídeos.');

      return { items: data || [], total: count ?? (data || []).length };
    },

    async findLatestPublishedAtByCreator() {
      const client = getClient();
      const { data, error } = await client
        .from('moments')
        .select('creator_id, published_at')
        .eq('is_available', true)
        .order('published_at', { ascending: false });

      if (error) throw mapSupabaseError(error, 'Erro ao consultar recência dos criadores.');

      const latestByCreator = new Map();
      for (const row of data || []) {
        if (!latestByCreator.has(row.creator_id)) {
          latestByCreator.set(row.creator_id, row.published_at);
        }
      }
      return latestByCreator;
    },

    async findById(id, { includeUnavailable = false } = {}) {
      const client = getClient();
      let query = client.from('moments').select(MOMENT_SELECT).eq('id', id);

      if (!includeUnavailable) {
        query = query.eq('is_available', true);
      }

      const { data, error } = await query.maybeSingle();
      if (error) throw mapSupabaseError(error, 'Erro ao buscar vídeo.');
      return data || null;
    },

    async create(payload) {
      const client = getClient();
      const { data, error } = await client
        .from('moments')
        .insert(payload)
        .select(MOMENT_SELECT)
        .single();

      if (error) throw mapSupabaseError(error, 'Erro ao cadastrar vídeo.');
      return data;
    },

    async update(id, payload) {
      const client = getClient();
      const { data, error } = await client
        .from('moments')
        .update(payload)
        .eq('id', id)
        .select(MOMENT_SELECT)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao atualizar vídeo.');
      return data || null;
    },

    async incrementLikes(id) {
      const client = getClient();

      if (typeof client.rpc === 'function') {
        const { data, error } = await client.rpc('increment_moment_likes', {
          p_moment_id: id,
        });

        if (!error) {
          const row = Array.isArray(data) ? data[0] : data;
          return row || null;
        }

        // Fall back gracefully if the SQL RPC function has not been applied yet
        if (error.code !== 'PGRST202' && error.code !== '42883') {
          throw mapSupabaseError(error, 'Erro ao registrar curtida no vídeo.');
        }
      }

      const { data: existing, error: fetchError } = await client
        .from('moments')
        .select('id, likes_count')
        .eq('id', id)
        .eq('is_available', true)
        .maybeSingle();

      if (fetchError) {
        throw mapSupabaseError(fetchError, 'Erro ao buscar vídeo para curtir.');
      }
      if (!existing) {
        return null;
      }

      const nextLikes = (Number(existing.likes_count) || 0) + 1;
      const { data: updated, error: updateError } = await client
        .from('moments')
        .update({ likes_count: nextLikes })
        .eq('id', id)
        .select('id, likes_count')
        .maybeSingle();

      if (updateError) {
        throw mapSupabaseError(updateError, 'Erro ao registrar curtida no vídeo.');
      }

      return updated || null;
    },

    async incrementReaction(id, kind) {
      const client = getClient();
      const defaultReactions = { brabo: 0, absurdo: 0, respeito: 0 };

      if (typeof client.rpc === 'function') {
        const { data, error } = await client.rpc('increment_moment_reaction', {
          p_moment_id: id,
          p_kind: kind,
        });

        if (!error) {
          if (!data) return null;
          const reactions =
            typeof data === 'object' && !Array.isArray(data)
              ? { ...defaultReactions, ...data }
              : Array.isArray(data) && data[0]
                ? { ...defaultReactions, ...(data[0].reactions || data[0]) }
                : null;
          return reactions ? { id, reactions } : null;
        }

        if (error.code !== 'PGRST202' && error.code !== '42883') {
          throw mapSupabaseError(error, 'Erro ao registrar reação no vídeo.');
        }
      }

      const { data: existing, error: fetchError } = await client
        .from('moments')
        .select('id, reactions')
        .eq('id', id)
        .eq('is_available', true)
        .maybeSingle();

      if (fetchError) {
        throw mapSupabaseError(fetchError, 'Erro ao buscar vídeo para reagir.');
      }
      if (!existing) {
        return null;
      }

      const current = { ...defaultReactions, ...(existing.reactions || {}) };
      current[kind] = (Number(current[kind]) || 0) + 1;

      const { data: updated, error: updateError } = await client
        .from('moments')
        .update({ reactions: current })
        .eq('id', id)
        .select('id, reactions')
        .maybeSingle();

      if (updateError) {
        throw mapSupabaseError(updateError, 'Erro ao registrar reação no vídeo.');
      }

      return updated || { id, reactions: current };
    },

    async remove(id) {
      const client = getClient();
      const { data, error } = await client
        .from('moments')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao remover vídeo.');
      return Boolean(data);
    },

    async existsByExternalUrl(url) {
      if (!url) return false;
      const client = getClient();
      // Published links often keep volatile params (?evlk=, ?avpt=...): also
      // match the canonical form stored in source_url_canonical.
      const results = await Promise.all([
        client.from('moments').select('id').eq('external_url', url).limit(1),
        client.from('moments').select('id').eq('source_url_canonical', url).limit(1),
      ]);

      for (const { error } of results) {
        if (error) {
          throw mapSupabaseError(error, 'Erro ao verificar duplicidade nos vídeos publicados.');
        }
      }
      return results.some(({ data }) => Boolean(data && data.length > 0));
    },

    async count() {
      const client = getClient();
      const { count, error } = await client
        .from('moments')
        .select('id', { count: 'exact', head: true });

      if (error) throw mapSupabaseError(error, 'Erro ao contar vídeos.');
      return count ?? 0;
    },
  };
}

export const momentRepository = createMomentRepository();
