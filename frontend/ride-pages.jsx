import { CancellationForm } from './cancellation';
import { Field, Form, Notice } from './layout';

const vehicleTypes = ['Car', 'Bike', 'Auto', 'SUV'];
const departureDate = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'
});
const rideUrl = (ride) => '/rides/' + (ride.id ?? ride._id);
const seatsLeft = (ride) => Math.max(0, ride.seats - ride.passengers.length);

function RideSummary({ ride }) {
    return (
        <>
            <h2>{ride.from} to {ride.to}</h2>
            <p>
                <time dateTime={ride.date.toISOString().slice(0, 10)}>{departureDate.format(ride.date)}</time>
                {' · '}{ride.time} IST · ₹{ride.price} per seat
            </p>
        </>
    );
}

export function Dashboard({ offeredRides, bookedRides }) {
    return (
        <>
            <h1>Your rides</h1>
            <p>Find a ride, offer a seat, or manage your bookings.</p>
            <div className="actions">
                <a className="button" href="/rides">Find rides</a>
                <a className="button quiet" href="/rides/create">Offer a ride</a>
            </div>
            <div className="split card-list">
                <section className="panel">
                    <h2>Rides you offer</h2>
                    <p>{offeredRides} active listings</p>
                    <a href="/rides/my-rides">View my rides</a>
                </section>
                <section className="panel">
                    <h2>Rides you booked</h2>
                    <p>{bookedRides} active bookings</p>
                    <a href="/rides/my-bookings">View my bookings</a>
                </section>
            </div>
        </>
    );
}

export function CreateRide({ csrfToken, error }) {
    return (
        <section className="panel narrow">
            <h1>Offer a ride</h1>
            <p>All departure times are in India Standard Time.</p>
            <Notice>{error}</Notice>
            <Form action="/rides/create" csrfToken={csrfToken} className="stack">
                <Field label="Pickup" name="from" maxLength={100} />
                <Field label="Destination" name="to" maxLength={100} />
                <div className="split">
                    <Field label="Date" type="date" name="date" />
                    <Field label="Time (IST)" type="time" name="time" />
                </div>
                <div className="split">
                    <Field label="Seats" type="number" name="seats" min={1} max={6} step={1} />
                    <Field label="Price per seat (₹)" type="number" name="price" min={0} max={999999.99} step={0.01} />
                </div>
                <label>Vehicle type
                    <select name="vehicleType" defaultValue="" required>
                        <option value="">Choose a type</option>
                        {vehicleTypes.map(type => <option key={type}>{type}</option>)}
                    </select>
                </label>
                <Field label="Vehicle registration" name="vehicleNumber" maxLength={20} />
                <label>Notes (optional)<textarea name="notes" maxLength={500} rows={3} /></label>
                <button type="submit" className="button">Post ride</button>
            </Form>
        </section>
    );
}

function ResultsPagination({ page, hasNext, filters }) {
    if (page === 1 && !hasNext) return null;
    const pageUrl = (number) => '/rides?' + new URLSearchParams({ ...filters, page: number });

    return (
        <nav className="actions" aria-label="Search results">
            {page > 1 && <a className="button quiet" href={pageUrl(page - 1)}>Previous page</a>}
            <span>Page {page}</span>
            {hasNext && <a className="button quiet" href={pageUrl(page + 1)}>Next page</a>}
        </nav>
    );
}

export function Rides({ rides, filters, page, hasNext, error }) {
    return (
        <>
            <h1>Find rides</h1>
            <form action="/rides" method="get" className="panel search">
                <Field label="Pickup" name="from" maxLength={100} defaultValue={filters.from} required={false} />
                <Field label="Destination" name="to" maxLength={100} defaultValue={filters.to} required={false} />
                <Field label="Departure date" type="date" name="date" defaultValue={filters.date} required={false} />
                <button type="submit" className="button">Search</button>
            </form>
            <Notice>{error}</Notice>
            {!rides.length && !error && <p>No rides found for this search.</p>}
            <div className="card-list split">
                {rides.map(ride => (
                    <article className="panel ride" key={ride.id}>
                        <RideSummary ride={ride} />
                        <p>{ride.driver?.name || 'Driver unavailable'} · {ride.vehicleType}</p>
                        <p>{seatsLeft(ride)} seats available</p>
                        <a className="button quiet" href={rideUrl(ride)}>View ride</a>
                    </article>
                ))}
            </div>
            <ResultsPagination page={page} hasNext={hasNext} filters={filters} />
        </>
    );
}

function BookingAction({ ride, owner, booked, expired, csrfToken }) {
    if (ride.status !== 'active') return <p>This ride is {ride.status}.</p>;
    if (booked) return <p>You have a seat on this ride. <a href="/rides/my-bookings">Manage your booking</a>.</p>;
    if (owner) return <p>You offered this ride. <a href="/rides/my-rides">Manage your listing</a>.</p>;
    if (expired) return <p>This ride has departed.</p>;
    if (!seatsLeft(ride)) return null;
    return (
        <Form action={rideUrl(ride) + '/book'} csrfToken={csrfToken}>
            <button type="submit" className="button">Book a seat</button>
        </Form>
    );
}

export function RideDetails({ ride, owner, booked, expired, details, csrfToken }) {
    return (
        <>
            <h1>Ride details</h1>
            <article className="panel narrow ride">
                <RideSummary ride={ride} />
                <p>Driver <strong>{ride.driver.name}</strong> · {ride.driver.college}</p>
                <p>{ride.vehicleType} · {seatsLeft(ride)} seats available</p>
                {ride.notes && <p className="ride-notes">{ride.notes}</p>}
                {details?.driver && (
                    <>
                        <h2>Pickup details</h2>
                        <p>Registration {details.vehicleNumber}</p>
                        <p>
                            <a href={'tel:' + details.driver.phone}>{details.driver.phone}</a>
                            {' · '}
                            <a href={'mailto:' + encodeURIComponent(details.driver.email)}>{details.driver.email}</a>
                        </p>
                    </>
                )}
                <BookingAction ride={ride} owner={owner} booked={booked} expired={expired} csrfToken={csrfToken} />
            </article>
        </>
    );
}

function RideActions({ ride, csrfToken, booking = false }) {
    const path = rideUrl(ride);
    return (
        <div className="actions">
            <a href={path}>View ride</a>
            {ride.status === 'active' && !ride.departed && (
                <div data-cancellation={booking ? 'booking' : 'ride'}>
                    <CancellationForm action={path + (booking ? '/cancel-booking' : '/cancel')}
                        booking={booking} csrfToken={csrfToken} />
                </div>
            )}
        </div>
    );
}

function PassengerList({ passengers }) {
    return (
        <>
            <h3>Passengers</h3>
            <ul>
                {passengers.map(passenger => (
                    <li key={passenger.id}>
                        {passenger.name} · <a href={'tel:' + passenger.phone}>{passenger.phone}</a>
                    </li>
                ))}
            </ul>
        </>
    );
}

export function MyRides({ rides, csrfToken }) {
    return (
        <>
            <h1>My rides</h1>
            <a className="button" href="/rides/create">Offer a ride</a>
            {!rides.length && <p>You haven’t offered any rides yet.</p>}
            <div className="card-list split">
                {rides.map(ride => (
                    <article className="panel ride" key={ride.id}>
                        <RideSummary ride={ride} />
                        <p>{ride.status === 'active' && ride.departed ? 'Departed' : ride.status} · {ride.passengers.length} of {ride.seats} seats booked</p>
                        {ride.status === 'active' && ride.passengers.length > 0 && <PassengerList passengers={ride.passengers} />}
                        <RideActions ride={ride} csrfToken={csrfToken} />
                    </article>
                ))}
            </div>
        </>
    );
}

function bookingStatus(ride) {
    if (ride.status === 'cancelled') return 'Cancelled by driver';
    return ride.departed ? 'Departed' : 'Seat booked';
}

export function MyBookings({ rides, csrfToken }) {
    return (
        <>
            <h1>My bookings</h1>
            {!rides.length && <p>You haven’t booked a ride. <a href="/rides">Find rides</a>.</p>}
            <div className="card-list split">
                {rides.map(ride => (
                    <article className="panel ride" key={ride.id}>
                        <RideSummary ride={ride} />
                        <p>{bookingStatus(ride)}</p>
                        <RideActions ride={ride} csrfToken={csrfToken} booking />
                    </article>
                ))}
            </div>
        </>
    );
}
