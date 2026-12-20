// Everything a guest reads, plus colours and which picture goes with which function.
// Edit here; the invitation picks it up on the next build. (This replaces Framer's property panel.)

export type Picture = "haldi" | "ladies" | "baraat" | "guests" | "mandap" | "none"

export const content = {
    colors: {
        teal: "#134E4A", // Peacock Teal
        ivory: "#FAF6EE", // Ivory Cream
        gold: "#C69C4B", // Warm Gold Foil
        ink: "#2A241E", // Deep Ink
    },
    couple: {
        names: "Jaishree & Jay",
        groom: "Jay Chapaneriya",
        groomParents: "Vireshbhai Chapaneriya & Gayatriben Chapaneriya",
        bride: "Jaishree Chandnani",
        brideParents: "Rajkumar Chandnani & Deepaben Chandnani",
    },
    // Opener captions, one per camera stop.
    opener: {
        invited: "You’re invited",
        walk: "Walking together",
        gateway: "Step through the gateway",
        hint: "Swipe to travel",
    },
    gate: {
        welcome: "स्वागतम्",
        tagline: "A celebration of love",
        button: "Open invitation",
    },
    invite: {
        invocation: "॥ शुभ विवाह ॥",
        host: "with their families, request the pleasure of your company at the wedding of",
        summary: "13 – 15 February 2027 · Shree Ganesh Party Plot, Bharuch",
    },
    celebrations: {
        title: "The Celebrations",
        subtitle: "days by the lake, memories forever",
    },
    // picture: haldi (couple at haldi), ladies (ladies' gathering), baraat (groom's procession),
    //          guests (priest & seated guests), mandap, none
    events: [
        { name: "ગણેશ સ્થાપના / મંડપ મહુરત", date: "Sat, 13 February", time: "3:00 PM", venue: "", picture: "mandap" },
        { name: "હલ્દી", date: "Sat, 13 February", time: "4:30 PM", venue: "", picture: "haldi" },
        { name: "ભોજન સમારંભ", date: "Sat, 13 February", time: "7:00 PM", venue: "", picture: "none" },
        { name: "ગ્રહશાંતિ", date: "Sun, 14 February", time: "9:00 AM", venue: "", picture: "guests" },
        { name: "મોસાળુ", date: "Sun, 14 February", time: "11:00 AM", venue: "", picture: "ladies" },
        { name: "જવારા", date: "Sun, 14 February", time: "11:30 AM", venue: "", picture: "none" },
        { name: "ભોજન સમારંભ", date: "Sun, 14 February", time: "12:30 PM", venue: "", picture: "none" },
        { name: "ગરબા નાઇટ", date: "Sun, 14 February", time: "8:30 PM", venue: "", picture: "ladies" },
        { name: "જાન પ્રસ્થાન", date: "Mon, 15 February", time: "1:00 PM", venue: "", picture: "baraat" },
        { name: "હસ્ત મેળાપ", date: "Mon, 15 February", time: "4:00 PM", venue: "", picture: "mandap" },
        { name: "ભોજન સમારંભ", date: "Mon, 15 February", time: "7:00 PM", venue: "", picture: "none" },
        { name: "રિસેપ્શન", date: "Mon, 15 February", time: "8:00 PM", venue: "", picture: "haldi" },
    ] as { name: string; date: string; time: string; venue: string; picture: Picture }[],
    ceremony: {
        invocation: "शुभ विवाह",
        title: "Wedding",
        date: "Monday, 15 February 2027 · Hast Melap 4:00 PM",
        dress: "Dress code · Traditional Formal",
        venue: "Bharuch, Shree Ganesh Party Plot, NH-8, near Luwara",
        mapUrl: "", // leave empty to search the venue on Google Maps
    },
}
