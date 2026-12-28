import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { looksLikeStl, STL_SNIFF_BYTES } from './stl'

const BUCKET = 'wiki-models'
const MAX_BYTES = 50 * 1024 * 1024

type PageRef = { id: string; campaign_id: string }

// Under the campaign's wiki key, so saving a page refreshes it too.
const modelKey = (page: PageRef) => ['wiki', page.campaign_id, 'model', page.id] as const

export function useWikiModel(page: PageRef) {
  return useQuery({
    queryKey: modelKey(page),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wiki_page_models')
        .select('storage_path, file_name, size_bytes')
        .eq('page_id', page.id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** The parsed model. A path's content never changes, so it is fetched once. */
export function useModelGeometry(storagePath: string, enabled: boolean) {
  return useQuery({
    queryKey: ['wiki-model-file', storagePath],
    enabled,
    staleTime: Infinity,
    structuralSharing: false,
    queryFn: async () => {
      const [{ STLLoader }, { data, error }] = await Promise.all([
        import('three/addons/loaders/STLLoader.js'),
        supabase.storage.from(BUCKET).download(storagePath),
      ])
      if (error) throw error
      const geometry = new STLLoader().parse(await data.arrayBuffer())
      // Many exporters leave the stored normals empty, which would render black.
      geometry.computeVertexNormals()
      return geometry
    },
  })
}

/** Best effort: a file left behind is invisible and only costs space. */
export async function removeModelFile(storagePath: string) {
  const { error } = await supabase.storage.from(BUCKET).remove([storagePath])
  if (error) console.warn('Could not remove an old model file', error)
}

export function useUploadModel(page: PageRef) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_BYTES) throw new Error('That file is over 50 MB. Reduce the model’s detail and try again.')
      if (!looksLikeStl(await file.slice(0, STL_SNIFF_BYTES).arrayBuffer(), file.size)) {
        throw new Error('That does not look like an STL file. Export the model as .stl and try again.')
      }

      const current = await supabase
        .from('wiki_page_models')
        .select('storage_path')
        .eq('page_id', page.id)
        .maybeSingle()
      if (current.error) throw current.error

      const path = `campaigns/${page.campaign_id}/wiki/${page.id}/${crypto.randomUUID()}.stl`
      // Browsers disagree on the type of .stl files; the bucket accepts only this one.
      const body = new File([file], 'model.stl', { type: 'model/stl' })
      const upload = await supabase.storage.from(BUCKET).upload(path, body, { contentType: 'model/stl' })
      if (upload.error) throw upload.error

      const row = { storage_path: path, file_name: file.name.slice(0, 200), size_bytes: file.size }
      // Not an upsert: page_id is insert-only, and an upsert would try to update it.
      const { error } = current.data
        ? await supabase.from('wiki_page_models').update(row).eq('page_id', page.id).select('id').single()
        : await supabase.from('wiki_page_models').insert({ page_id: page.id, ...row })
      if (error) {
        await removeModelFile(path)
        throw error
      }
      if (current.data) await removeModelFile(current.data.storage_path)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: modelKey(page) }),
  })
}

export function useRemoveModel(page: PageRef) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from('wiki_page_models')
        .delete()
        .eq('page_id', page.id)
        .select('storage_path')
      if (error) throw error
      for (const row of data) await removeModelFile(row.storage_path)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: modelKey(page) }),
  })
}
