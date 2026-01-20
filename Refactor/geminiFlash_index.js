/**
 * @typedef {Object} User
 * @property {string} id - Unique identifier for the user
 * @property {string} name - User's name
 * @property {string} tier - Membership tier (e.g., 'gold', 'silver')
 * @property {number} joined - Year the user joined
 */

/**
 * @typedef {Object} CategoryDiscount
 * @property {string} category - Category name
 * @property {number} rate - Discount rate (0.0 to 1.0)
 */

/**
 * @typedef {Object} Item
 * @property {number} price - Original price of the item
 * @property {string} cat - Category of the item
 */

const users = [
    { id: "001", name: "Alice", tier: "gold", joined: 2012 },
    { id: "002", name: "Bob", tier: "silver", joined: 2024 }
];

const categoryDiscounts = [
    { category: "electronics", rate: 0.10 },
    { category: "books", rate: 0.05 }
];

/**
 * Pre-computed Maps for O(1) lookup to replace O(n) array searches.
 */
const userLookup = new Map(users.map(u => [u.id, u]));
const discountLookup = new Map(categoryDiscounts.map(d => [d.category, d.rate]));

/**
 * Processes an order for a given user and calculates the final total after discounts.
 * 
 * @param {string} userId - The ID of the user placing the order.
 * @param {Item[]} items - The items being purchased.
 * @returns {string} - A formatted string representing the final total.
 * @throws {Error} - Throws an error if the user is not found.
 */
const processOrder = (userId, items) => {
    const user = userLookup.get(userId);

    if (!user) {
        throw new Error(`User with ID ${userId} not found`);
    }

    const { name, tier, joined } = user;

    /**
     * Calculate total price using reduce for a cleaner functional approach.
     * Replaces O(n*m) nested loops with O(n) total processing time.
     */
    const subtotal = items.reduce((acc, { price, cat }) => {
        // Optimized O(1) category discount lookup
        const categoryDiscountRate = discountLookup.get(cat) ?? 0;
        let finalPrice = price * (1 - categoryDiscountRate);

        // Apply tier-based discount
        if (tier === "gold") {
            finalPrice *= 0.9;
        }

        return acc + finalPrice;
    }, 0);

    // Apply loyalty discount for long-term members
    const loyaltyDiscount = joined < 2015 ? 5 : 0;
    const finalTotal = subtotal - loyaltyDiscount;

    return `Total for ${name} is: ${finalTotal}`;
};

// Execution / Example Usage
try {
    const result = processOrder("001", [
        { price: 100, cat: "electronics" },
        { price: 50, cat: "books" }
    ]);
    console.log(result);
} catch (error) {
    console.error(`Order Processing Error: ${error.message}`);
}