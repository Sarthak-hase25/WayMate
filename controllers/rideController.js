const { renderPage } = require('../dist/render.cjs');
const mongoose = require('mongoose');
const Ride = require('../models/ride');

const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

function departureWindow() {
    const fields = Object.fromEntries(clock.formatToParts().map(part => [part.type, part.value]));
    const today = new Date(fields.year + '-' + fields.month + '-' + fields.day);
    return [{ date: { $gt: today } }, { date: today, time: { $gte: fields.hour + ':' + fields.minute } }];
}

exports.departureWindow = departureWindow;

function isDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function literal(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const createPage = (res, error = null) => renderPage(res, 'create-ride', { title: 'Offer a ride', error });

exports.validateId = (req, res, next) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(404);
    next();
};

exports.showCreateRide = (req, res) => createPage(res);

exports.createRide = async (req, res) => {
    const fields = ['from', 'to', 'date', 'time', 'seats', 'price', 'vehicleType', 'vehicleNumber'];
    const { from, to, date, time, seats, price, vehicleType, vehicleNumber, notes = '' } = req.body;
    if (!fields.every(field => typeof req.body[field] === 'string') || typeof notes !== 'string'
        || !isDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
        || !/^[1-6]$/.test(seats) || !/^\d{1,6}(\.\d{1,2})?$/.test(price)) {
        return createPage(res.status(400), 'Check the departure, seat count, and price.');
    }
    const [, sameDay] = departureWindow();
    const departureDate = new Date(date);
    if (departureDate < sameDay.date || (+departureDate === +sameDay.date && time < sameDay.time.$gte)) {
        return createPage(res.status(400), 'Choose a departure that has yet to pass. Ride times are in IST.');
    }
    try {
        await Ride.create({
            driver: req.session.userId, from, to, date, time, seats, price, vehicleType, vehicleNumber, notes
        });
    } catch (error) {
        if (error.name === 'ValidationError') return createPage(res.status(400), 'Check the ride details and field lengths.');
        throw error;
    }
    res.redirect('/rides');
};

exports.showRideDetails = async (req, res) => {
    const ride = await Ride.findById(req.params.id)
        .select('-vehicleNumber')
        .populate('driver', 'name college')
        .lean();
    if (!ride?.driver) return res.sendStatus(404);
    const owner = String(ride.driver._id) === req.session.userId;
    const booked = ride.passengers.some(id => String(id) === req.session.userId);
    if (ride.status !== 'active' && !owner && !booked) return res.sendStatus(404);
    const [, sameDay] = departureWindow();
    const expired = ride.date < sameDay.date || (+ride.date === +sameDay.date && ride.time < sameDay.time.$gte);
    const details = ride.status === 'active' && (owner || booked)
        ? await Ride.findOne({
            _id: ride._id, status: 'active',
            ...(owner ? { driver: req.session.userId } : { passengers: req.session.userId })
        }).select('vehicleNumber driver').populate('driver', 'email phone').lean()
        : null;
    renderPage(res, 'ride-details', { title: 'Ride details', ride, owner, booked, expired, details });
};

exports.bookRide = async (req, res) => {
    const userId = req.session.userId;
    const ride = await Ride.findOneAndUpdate({
        _id: req.params.id,
        status: 'active',
        driver: { $ne: userId },
        passengers: { $ne: userId },
        $or: departureWindow(),
        $expr: { $lt: [{ $size: '$passengers' }, '$seats'] }
    }, { $addToSet: { passengers: userId } });
    if (!ride) return res.status(409).send('This seat is unavailable. Return to your bookings or look for another ride.');
    res.redirect('/rides/' + ride.id);
};

function addDepartureStatus(ride) {
    const [, sameDay] = departureWindow();
    const departed = ride.date < sameDay.date || (+ride.date === +sameDay.date && ride.time < sameDay.time.$gte);
    return { ...ride.toObject({ virtuals: true }), departed };
}

exports.myRides = async (req, res) => {
    const rides = await Ride.find({ driver: req.session.userId })
        .populate('passengers', 'name phone')
        .sort({ date: -1 });
    renderPage(res, 'my-rides', { title: 'My rides', rides: rides.map(addDepartureStatus) });
};

exports.myBookings = async (req, res) => {
    const rides = await Ride.find({ passengers: req.session.userId })
        .select('from to date time price status')
        .sort({ date: 1 });
    renderPage(res, 'my-bookings', { title: 'My bookings', rides: rides.map(addDepartureStatus) });
};

exports.cancelRide = async (req, res) => {
    const result = await Ride.updateOne({ _id: req.params.id, driver: req.session.userId, status: 'active', $or: departureWindow() },
        { $set: { status: 'cancelled' } });
    if (!result.matchedCount) return res.sendStatus(404);
    res.redirect('/rides/my-rides');
};

exports.cancelBooking = async (req, res) => {
    const result = await Ride.updateOne({ _id: req.params.id, passengers: req.session.userId, status: 'active', $or: departureWindow() },
        { $pull: { passengers: req.session.userId } });
    if (!result.matchedCount) return res.sendStatus(404);
    res.redirect('/rides/my-bookings');
};

exports.listRides = async (req, res) => {
    const { from = '', to = '', date = '', page = '1' } = req.query;
    if (![from, to].every(value => typeof value === 'string' && value.length <= 100)
        || !(date === '' || isDate(date)) || typeof page !== 'string' || !/^[1-9]\d{0,2}$/.test(page)) {
        return renderPage(res.status(400), 'rides', {
            title: 'Find rides', rides: [], filters: {}, page: 1, hasNext: false, error: 'Check the search filters.'
        });
    }
    const query = { status: 'active', $or: departureWindow() };
    if (from.trim()) query.from = { $regex: literal(from.trim()), $options: 'i' };
    if (to.trim()) query.to = { $regex: literal(to.trim()), $options: 'i' };
    if (date) query.date = new Date(date);
    const pageSize = 12;
    const rides = await Ride.find(query).select('-vehicleNumber').populate('driver', 'name college')
        .sort({ date: 1, time: 1, _id: 1 }).skip((Number(page) - 1) * pageSize).limit(pageSize + 1);
    renderPage(res, 'rides', {
        title: 'Find rides', rides: rides.slice(0, pageSize), filters: { from, to, date },
        page: Number(page), hasNext: Number(page) < 999 && rides.length > pageSize
    });
};
