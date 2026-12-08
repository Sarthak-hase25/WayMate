export function Home({ signedIn }) {
    return (
        <section className="hero">
            <div>
                <h1>Find a seat on a local ride</h1>
                <p>Search by pickup, destination, and date. If you’re driving, list your departure and the seats you have available.</p>
                <div className="actions">
                    <a href={signedIn ? '/rides' : '/login'} className="button">Find rides</a>
                    <a href={signedIn ? '/rides/create' : '/signup'} className="button quiet">
                        {signedIn ? 'Offer a ride' : 'Create an account'}
                    </a>
                </div>
            </div>
            <div className="hero-note">
                <h2>What you can see before booking</h2>
                <ul>
                    <li>Pickup, destination, and departure time</li>
                    <li>Price per seat and available seats</li>
                    <li>Driver name and vehicle type</li>
                </ul>
                <p>Driver contact details and vehicle registration are available after booking.</p>
            </div>
        </section>
    );
}

export function Privacy() {
    return (
        <article className="prose">
            <h1>Privacy Policy</h1>
            <h2>Information WayMate uses</h2>
            <p>To operate your account, WayMate stores your name, email address, phone number, college or organization, and a password hash. If you enable two-step verification, WayMate stores an encrypted authenticator key and hashes of your recovery codes.</p>
            <h2>Ride information</h2>
            <p>Signed-in members can browse active rides and see the pickup, destination, departure, price, vehicle type, driver name, and any notes the driver adds. For an active booking, the passenger can see the driver’s email address, phone number, and vehicle registration. The driver can see booked passengers’ names and phone numbers.</p>
            <h2>Sessions and security</h2>
            <p>WayMate uses a session cookie to keep you signed in and protect forms. It keeps temporary rate-limit records to restrict repeated requests and sign-in attempts.</p>
            <h2>Manage your details</h2>
            <p>You can update your account information, change your password, and manage rides and bookings from your account.</p>
        </article>
    );
}

export function Terms() {
    return (
        <article className="prose">
            <h1>Terms and Conditions</h1>
            <h2>Offering and booking rides</h2>
            <p>Provide accurate account and ride information. Drivers set the route, time, seat count, and price. Riders and drivers coordinate the pickup and any payment directly. WayMate lists rides and records bookings.</p>
            <h2>Cancellations</h2>
            <p>If your plans change, cancel the booking or ride in WayMate as soon as you can. A driver’s cancellation cancels the ride for its passengers.</p>
            <h2>Safety and conduct</h2>
            <p>Follow applicable driving and transport laws. Drivers are responsible for having the license, insurance, and vehicle condition required for their trip. Treat other members respectfully and use contact details only to coordinate the ride.</p>
        </article>
    );
}

export function NotFound() {
    return (
        <>
            <h1>Page not found</h1>
            <p>Check the address or return to the home page.</p>
            <a className="button" href="/">Go home</a>
        </>
    );
}
