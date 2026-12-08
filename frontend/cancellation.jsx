import { Form } from './layout';

export function CancellationForm({ action, csrfToken, booking }) {
    function confirmCancellation(event) {
        const message = booking ? 'Cancel your booking?' : 'Cancel this ride for all passengers?';
        if (!window.confirm(message)) event.preventDefault();
    }

    return (
        <Form action={action} csrfToken={csrfToken} onSubmit={confirmCancellation}>
            <button type="submit" className="button quiet">{booking ? 'Cancel booking' : 'Cancel ride'}</button>
        </Form>
    );
}
