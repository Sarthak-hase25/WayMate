import { renderToString } from 'react-dom/server';
import { Layout } from './layout';
import { Home, NotFound, Privacy, Terms } from './public-pages';
import { Login, Signup, Profile, MfaLogin, MfaSetup, MfaRecovery } from './account-pages';
import { Dashboard, CreateRide, Rides, RideDetails, MyRides, MyBookings } from './ride-pages';

const pages = {
    home: Home,
    '404': NotFound,
    privacy: Privacy,
    terms: Terms,
    login: Login,
    signup: Signup,
    profile: Profile,
    'mfa-login': MfaLogin,
    'mfa-setup': MfaSetup,
    'mfa-recovery': MfaRecovery,
    dashboard: Dashboard,
    'create-ride': CreateRide,
    rides: Rides,
    'ride-details': RideDetails,
    'my-rides': MyRides,
    'my-bookings': MyBookings
};

export function renderPage(res, page, { title, ...props }) {
    const Page = pages[page];
    const { csrfToken, user } = res.locals;
    const signedIn = Boolean(user);
    const hasCancellations = (page === 'my-rides' || page === 'my-bookings')
        && props.rides.some(ride => ride.status === 'active' && !ride.departed);

    const html = renderToString(
        <Layout title={title} csrfToken={csrfToken} signedIn={signedIn} loadCancellation={hasCancellations}>
            <Page {...props} csrfToken={csrfToken} signedIn={signedIn} />
        </Layout>
    );
    res.type('html').send('<!doctype html>' + html);
}
