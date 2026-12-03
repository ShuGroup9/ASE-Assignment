"use client"

import { useState } from "react"

type Note = {
    id: number
    title: string
    category: string
    description: string
    date: string
    updatedAt: string | null
}

type FollowUpReply = {
    id: number
    message: string
    date: string
}

type FollowUp = {
    id: number
    supervisorName: string
    relatedEvidence: string
    message: string
    date: string
    isRead: boolean
    replies: FollowUpReply[]
}

export default function Page() {
    const [notes, setNotes] = useState<Note[]>([])
    const [title, setTitle] = useState("")
    const [category, setCategory] = useState("Documentation")
    const [description, setDescription] = useState("")
    const [editingId, setEditingId] = useState<number | null>(null)

    const [followUps, setFollowUps] = useState<FollowUp[]>([])
    const [replyTexts, setReplyTexts] = useState<Record<number, string>>({})

    function saveNote(e: React.SubmitEvent<HTMLFormElement>) {
        e.preventDefault()

        if (!title.trim() || !description.trim()) return

        const currentDateTime = new Date().toLocaleString("en-GB", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        })

        if (editingId !== null) {
            setNotes(previous => previous.map(note =>
                note.id === editingId && (
                    note.title !== title ||
                    note.category !== category ||
                    note.description !== description
                )
                    ? { ...note, title, category, description, updatedAt: currentDateTime }
                    : note
            ))
        } else {
            setNotes(previous => [
                ...previous,
                {
                    id: Date.now(),
                    title,
                    category,
                    description,
                    date: currentDateTime,
                    updatedAt: null
                }
            ])
        }

        cancelEdit()
    }

    function editNote(note: Note) {
        setTitle(note.title)
        setCategory(note.category)
        setDescription(note.description)
        setEditingId(note.id)
    }

    function deleteNote(id: number) {
        if (window.confirm("Are you sure you want to delete this note?")) {
            setNotes(notes.filter(note => note.id !== id))

            if (editingId === id) {
                cancelEdit()
            }
        }
    }

    function cancelEdit() {
        setEditingId(null)
        setTitle("")
        setCategory("Documentation")
        setDescription("")
    }

    function markAsRead(id: number) {
        setFollowUps(previous =>
            previous.map(followUp =>
                followUp.id === id
                    ? { ...followUp, isRead: true }
                    : followUp
            )
        )
    }

    function sendReply(id: number) {
        const message = replyTexts[id]?.trim()

        if (!message) return

        const newReply: FollowUpReply = {
            id: Date.now(),
            message,
            date: new Date().toLocaleString("en-GB")
        }

        setFollowUps(previous =>
            previous.map(followUp =>
                followUp.id === id
                    ? {
                        ...followUp,
                        isRead: true,
                        replies: [...followUp.replies, newReply]
                    }
                    : followUp
            )
        )

        setReplyTexts(previous => ({
            ...previous,
            [id]: ""
        }))
    }

    const unreadCount = followUps.filter(
        followUp => !followUp.isRead
    ).length

    return (
        <main className="bg-light min-vh-100 py-5">
            <div className="container">

                <div className="mb-4">
                    <h2 className="fw-bold text-success">
                        Student Notes
                    </h2>

                    <p className="text-secondary">
                        Record your work and contributions to your group project.
                    </p>
                </div>

                <section className="card border-0 shadow-sm mb-5">
                    <div className="card-body p-4">
                        <h4 className="fw-bold text-success mb-4">
                            {editingId !== null ? "Edit your note" : "Add a new note"}
                        </h4>

                        <form onSubmit={saveNote}>
                            <div className="mb-3">
                                <label
                                    htmlFor="noteTitle"
                                    className="form-label fw-semibold"
                                >
                                    Note title
                                </label>

                                <input
                                    id="noteTitle"
                                    type="text"
                                    className="form-control"
                                    placeholder="What You Worked on"
                                    value={title}
                                    onChange={e => setTitle(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label
                                    htmlFor="noteCategory"
                                    className="form-label fw-semibold"
                                >
                                    Category
                                </label>

                                <select
                                    id="noteCategory"
                                    className="form-control"
                                    value={category}
                                    onChange={e => setCategory(e.target.value)}
                                >
                                    <option>Documentation</option>
                                    <option>Meeting</option>
                                    <option>Research</option>
                                    <option>Learning</option>
                                    <option>Offline work</option>
                                    <option>Absence</option>
                                </select>
                            </div>

                            <div className="mb-4">
                                <label
                                    htmlFor="noteDescription"
                                    className="form-label fw-semibold"
                                >
                                    Description of your work
                                </label>

                                <textarea
                                    id="noteDescription"
                                    className="form-control"
                                    rows={5}
                                    placeholder="Describe what you worked on and how it contributed to your project..."
                                    value={description}
                                    onChange={e => setDescription(e.target.value)}
                                    required
                                />

                                <small className="text-secondary">
                                    Please do not include sensitive personal or medical information.
                                </small>
                            </div>

                            <button
                                type="submit"
                                className="btn btn-success px-4"
                            >
                                {editingId !== null ? "Save changes" : "Add note"}
                            </button>

                            {editingId !== null && (
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary ms-2"
                                    onClick={cancelEdit}
                                >
                                    Cancel
                                </button>
                            )}
                        </form>
                    </div>
                </section>

                <section className="mb-5">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h4 className="fw-bold text-success mb-0">
                            Your previous notes
                        </h4>

                        <span className="badge bg-success rounded-pill">
                            {notes.length} notes
                        </span>
                    </div>

                    {notes.length === 0 ? (
                        <div className="card border-0 shadow-sm">
                            <div className="card-body text-center py-5">
                                <div className="display-4 mb-3">
                                    📄
                                </div>

                                <h5 className="fw-bold">
                                    No notes yet
                                </h5>

                                <p className="text-secondary mb-0">
                                    Your contributions will appear here when you add a note.
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div className="row g-3">
                            {notes.map(note => (
                                <div className="col-12" key={note.id}>
                                    <div className="card border-0 shadow-sm">
                                        <div className="card-body p-4">
                                            <div className="d-flex justify-content-between flex-wrap gap-2">
                                                <div>
                                                    <span className="badge bg-success-subtle text-success mb-2">
                                                        {note.category}
                                                    </span>

                                                    <h5 className="fw-bold">
                                                        {note.title}
                                                    </h5>
                                                </div>

                                                <div className="text-end">
                                                    <small className="text-secondary d-block">
                                                        Created: {note.date}
                                                    </small>

                                                    {note.updatedAt !== null ? (
                                                        <>
                                                            <span className="badge bg-warning text-dark mt-1">
                                                                Edited
                                                            </span>
                                                            <small className="text-secondary d-block mt-1">
                                                                Last edited: {note.updatedAt}
                                                            </small>
                                                        </>
                                                    ) : (
                                                        <span className="badge bg-secondary mt-1">
                                                            Not edited
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <p className="text-secondary mt-2">
                                                {note.description}
                                            </p>

                                            <div className="d-flex gap-2">
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-success"
                                                    onClick={() => editNote(note)}
                                                >
                                                    Edit
                                                </button>

                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-danger"
                                                    onClick={() => deleteNote(note.id)}
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                <section className="mb-5">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h4 className="fw-bold text-success mb-0">
                            Supervisor follow-ups
                        </h4>

                        <span
                            className="badge bg-success rounded-pill"
                            aria-live="polite"
                        >
                            {unreadCount} unread
                        </span>
                    </div>

                    <p className="text-secondary mb-4">
                        View and respond to feedback from your project supervisors.
                    </p>

                    {followUps.length === 0 ? (
                        <div className="card border-0 shadow-sm">
                            <div className="card-body text-center py-5">
                                <div className="display-4 mb-3">
                                    💬
                                </div>

                                <h5 className="fw-bold">
                                    No supervisor follow-ups
                                </h5>

                                <p className="text-secondary mb-0">
                                    Feedback from your supervisors will appear here.
                                </p>
                            </div>
                        </div>
                    ) : (
                        followUps.map(followUp => (
                            <div
                                className="card border-0 shadow-sm mb-4"
                                key={followUp.id}
                            >
                                <div className="card-body p-4">

                                    <div className="d-flex justify-content-between flex-wrap gap-2 mb-3">
                                        <div>
                                            <h5 className="fw-bold">
                                                {followUp.supervisorName}
                                            </h5>

                                            <span className="text-secondary">
                                                {followUp.date}
                                            </span>
                                        </div>

                                        <div>
                                            {!followUp.isRead ? (
                                                <span className="badge bg-warning text-dark">
                                                    Unread
                                                </span>
                                            ) : (
                                                <span className="badge bg-secondary">
                                                    Read
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="mb-3">
                                        <strong>Related evidence: </strong>
                                        {followUp.relatedEvidence}
                                    </div>

                                    <div className="bg-light border rounded p-3 mb-3">
                                        <h6 className="fw-bold">
                                            Supervisor feedback
                                        </h6>

                                        <p className="mb-0">
                                            {followUp.message}
                                        </p>
                                    </div>

                                    {!followUp.isRead && (
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-success mb-3"
                                            onClick={() => markAsRead(followUp.id)}
                                        >
                                            Mark as read
                                        </button>
                                    )}

                                    {followUp.replies.length > 0 && (
                                        <div className="mb-4">
                                            <h6 className="fw-bold">
                                                Your previous replies
                                            </h6>

                                            {followUp.replies.map(reply => (
                                                <div
                                                    className="border rounded p-3 mb-2"
                                                    key={reply.id}
                                                >
                                                    <div className="d-flex justify-content-between flex-wrap">
                                                        <strong>Your reply</strong>

                                                        <small className="text-secondary">
                                                            {reply.date}
                                                        </small>
                                                    </div>

                                                    <p className="mb-0 mt-2">
                                                        {reply.message}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <div className="mb-3">
                                        <label
                                            htmlFor={`reply-${followUp.id}`}
                                            className="form-label fw-semibold"
                                        >
                                            Reply to your supervisor
                                        </label>

                                        <textarea
                                            id={`reply-${followUp.id}`}
                                            className="form-control"
                                            rows={3}
                                            placeholder="Write your response to your supervisor..."
                                            value={replyTexts[followUp.id] || ""}
                                            onChange={e =>
                                                setReplyTexts(previous => ({
                                                    ...previous,
                                                    [followUp.id]: e.target.value
                                                }))
                                            }
                                        />
                                    </div>

                                    <button
                                        type="button"
                                        className="btn btn-success"
                                        disabled={!replyTexts[followUp.id]?.trim()}
                                        onClick={() => sendReply(followUp.id)}
                                    >
                                        Send reply
                                    </button>

                                </div>
                            </div>
                        ))
                    )}
                </section>

            </div>
        </main>
    )
}
