import type { Editor } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import type { MouseEvent, ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { type DocNode } from './doc'
import { WikiLink, type WikiLinkOptions } from './wikiLink'

type Props = {
  /** Initial document. Remount (change `key`) to load a different one. */
  value: DocNode
  links: WikiLinkOptions
  /** Present means editable. Called with the new document on every change. */
  onChange?: (doc: DocNode) => void
  label: string
}

/** Tiptap document, read-only or editable. */
export function RichText({ value, links, onChange, label }: Props) {
  const navigate = useNavigate()
  const editable = onChange !== undefined

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] } }), WikiLink.configure(links)],
    content: value,
    editable,
    shouldRerenderOnTransaction: editable,
    editorProps: {
      attributes: {
        class: editable ? 'prose-wiki min-h-40 px-3 py-2 focus:outline-none' : 'prose-wiki',
        ...(editable ? { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label } : {}),
      },
    },
    onUpdate: ({ editor }) => onChange?.(editor.getJSON() as DocNode),
  })

  // Wiki links are real anchors; route them through the SPA instead of reloading.
  function onClick(event: MouseEvent<HTMLDivElement>) {
    const anchor = (event.target as HTMLElement).closest('a')
    if (!anchor) return
    if (editable) {
      event.preventDefault()
      return
    }
    const slug = anchor.getAttribute('data-wiki-link')
    if (slug && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
      event.preventDefault()
      navigate(links.hrefFor(slug))
    }
  }

  if (!editable) {
    return (
      <div onClick={onClick}>
        <EditorContent editor={editor} />
      </div>
    )
  }

  return (
    <div className="rounded-md border border-border bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
      {editor && <Toolbar editor={editor} label={label} />}
      <div onClick={onClick}>
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}

function Toolbar({ editor, label }: { editor: Editor; label: string }) {
  const chain = () => editor.chain().focus()
  return (
    <div
      role="toolbar"
      aria-label={`${label} formatting`}
      className="flex flex-wrap gap-1 border-b border-border px-2 py-1.5"
    >
      <ToolButton active={editor.isActive('bold')} onClick={() => chain().toggleBold().run()} label="Bold">
        <span className="font-bold">B</span>
      </ToolButton>
      <ToolButton active={editor.isActive('italic')} onClick={() => chain().toggleItalic().run()} label="Italic">
        <span className="italic">I</span>
      </ToolButton>
      <ToolButton
        active={editor.isActive('heading', { level: 2 })}
        onClick={() => chain().toggleHeading({ level: 2 }).run()}
        label="Heading"
      >
        H2
      </ToolButton>
      <ToolButton
        active={editor.isActive('heading', { level: 3 })}
        onClick={() => chain().toggleHeading({ level: 3 }).run()}
        label="Subheading"
      >
        H3
      </ToolButton>
      <ToolButton
        active={editor.isActive('bulletList')}
        onClick={() => chain().toggleBulletList().run()}
        label="Bulleted list"
      >
        • List
      </ToolButton>
      <ToolButton
        active={editor.isActive('orderedList')}
        onClick={() => chain().toggleOrderedList().run()}
        label="Numbered list"
      >
        1. List
      </ToolButton>
      <ToolButton
        active={editor.isActive('blockquote')}
        onClick={() => chain().toggleBlockquote().run()}
        label="Quote"
      >
        “ ”
      </ToolButton>
      <span className="ml-auto self-center px-1 text-xs text-muted">
        Type <code>[[Page name]]</code> to link a page
      </span>
    </div>
  )
}

function ToolButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean
  onClick: () => void
  label: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={`min-h-8 min-w-8 rounded px-2 text-sm ${active ? 'bg-accent text-accent-text' : 'hover:bg-surface-2'}`}
    >
      {children}
    </button>
  )
}
