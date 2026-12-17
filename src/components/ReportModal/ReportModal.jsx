import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { report, errorMessage } from '../../http';
import styles from './ReportModal.module.css';

const REASONS = [
    { id: 'harassment', label: 'Harassment or bullying' },
    { id: 'hate', label: 'Hate speech' },
    { id: 'spam', label: 'Spam or scams' },
    { id: 'impersonation', label: 'Pretending to be someone else' },
    { id: 'other', label: 'Something else' },
];

const ReportModal = ({ user, roomId, onClose }) => {
    const [reason, setReason] = useState('');
    const [details, setDetails] = useState('');
    const [sending, setSending] = useState(false);

    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    async function submit(e) {
        e.preventDefault();
        if (!reason) {
            toast.error('Choose a reason');
            return;
        }
        setSending(true);
        try {
            await report({ userId: user.id, roomId, reason, details: details.trim() || undefined });
            toast.success(`Thanks. We received your report about ${user.name}.`);
            onClose();
        } catch (err) {
            toast.error(errorMessage(err, 'Could not send the report'));
            setSending(false);
        }
    }

    return (
        <div className={styles.mask} onClick={(e) => e.target === e.currentTarget && onClose()}>
            <form className={styles.body} role="dialog" aria-modal="true" aria-labelledby="report-title" onSubmit={submit}>
                <h3 id="report-title">Report {user.name}</h3>
                <p className={styles.hint}>Reports are private. {user.name} won’t know who sent it.</p>
                <div role="radiogroup" className={styles.reasons}>
                    {REASONS.map((r) => (
                        <label key={r.id} className={reason === r.id ? styles.selected : ''}>
                            <input
                                type="radio"
                                name="reason"
                                value={r.id}
                                checked={reason === r.id}
                                onChange={() => setReason(r.id)}
                            />
                            {r.label}
                        </label>
                    ))}
                </div>
                <textarea
                    aria-label="Details (optional)"
                    placeholder="Anything else we should know? (optional)"
                    maxLength={500}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                />
                <div className={styles.buttons}>
                    <button type="button" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className={styles.primary} disabled={sending}>
                        {sending ? 'Sending…' : 'Send report'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default ReportModal;
