/**
 * @typedef {Object} User
 * @property {string} id
 * @property {string} name
 * @property {string} tier
 * @property {number} joined
 */

/**
 * @typedef {Object} Item
 * @property {number} price
 * @property {string} cat
 */

const users = [
    { id: "001", name: "Alice", tier: "gold", joined: 2012 },
    { id: "002", name: "Bob", tier: "silver", joined: 2024 },
];

const categoryDiscounts = [
    { category: "electronics", rate: 0.1 },
    { category: "books", rate: 0.05 },
];

// Optimization: Previsit data into Maps for O(1) access
// This replaces the O(n) lookup inside the function
const userLookup = new Map(users.map((u) => [u.id, u]));
const discountLookup = new Map(categoryDiscounts.map((d) => [d.category, d.rate]));

/**
 * Processes an order for a given user, applying category and tier discounts.
 *
 * @param {string} userId - The ID of the user.
 * @param {Item[]} items - Array of items to process.
 * @returns {string} The final total message.
 * @throws {Error} Throws an error if the user is not found.
 */
const processOrder = (userId, items) => {
    const user = userLookup.get(userId);

    // Guard Clause / Early Return pattern
    if (!user) {
        throw new Error(`User with ID "${userId}" not found.`);
    }

    const { name, tier, joined } = user;

    // Use reduce for cleaner accumulation logic
    let total = items.reduce((acc, { price, cat }) => {
        // O(1) Category lookup
        const discountRate = discountLookup.get(cat) || 0;
        let itemPrice = price * (1 - discountRate);

        // Apply tier discount
        if (tier === "gold") {
            itemPrice *= 0.9;
        }

        return acc + itemPrice;
    }, 0);

    // Loyalty discount logic
    if (joined < 2015) {
        total -= 5;
    }

    return `Total for ${name} is: ${total}`;
};

// Example Usage
try {
    console.log(
        processOrder("001", [
            { price: 100, cat: "electronics" }, // 100 * 0.9 * 0.9 = 81
            { price: 50, cat: "books" },        // 50 * 0.95 * 0.9 = 42.75
        ])
    );
} catch (error) {
    console.error(error.message);
}
