import { hydrateRoot } from 'react-dom/client';
import { CancellationForm } from './cancellation';

for (const element of document.querySelectorAll('[data-cancellation]')) {
    const form = element.querySelector('form');
    const action = form.getAttribute('action');
    const csrfToken = form.elements.namedItem('_csrf').value;
    hydrateRoot(element, (
        <CancellationForm action={action} csrfToken={csrfToken} booking={element.dataset.cancellation === 'booking'} />
    ));
}
