import { KIND, type CatalogueItem } from '@/lib/site'
import { CopyPrompt } from './bits'

export type OpenResource = { id: string; body: string | null; url: string | null; storage_path: string | null }

export function ResourceCard({ item, open }: { item: CatalogueItem; open?: OpenResource }) {
  return (
    <section className="resource" id={`r-${item.id}`}>
      <header>
        <div><small>{KIND[item.kind]}{item.access === 'paid' && ' · paid members'}</small><h3>{item.title}</h3>{item.description && <p>{item.description}</p>}</div>
        {!item.ready && <span className="lock">Coming soon</span>}
        {open?.body && <CopyPrompt id={item.id} text={open.body} />}
        {item.ready && open && !open.body && <a className="button small" href={`/api/files/${item.id}`}>{item.kind === 'link' ? 'Open' : 'Download'}</a>}
        {item.ready && !open && <span className="lock">{item.access === 'paid' ? 'Paid members' : 'Members, free'}</span>}
      </header>
      {open?.body && <pre>{open.body}</pre>}
    </section>
  )
}
