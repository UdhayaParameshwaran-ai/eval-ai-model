/**
 * @typedef {Object} User
 * @property {string} id - Unique user identifier
 * @property {string} name - User's full name
 * @property {string} tier - Membership tier (e.g., 'gold', 'silver')
 * @property {number} joined - Year the user joined
 */

/**
 * @typedef {Object} CategoryDiscount
 * @property {string} category - Product category
 * @property {number} rate - Discount rate (0-1)
 */

/**
 * @typedef {Object} Item
 * @property {number} price - Price of the item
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

// Optimization: Pre-compute lookups for O(1) access
// Replaces O(n) search in users array and O(n*m) nested loop for discounts
const usersMap = new Map(users.map(user => [user.id, user]));
const discountsMap = new Map(categoryDiscounts.map(d => [d.category, d.rate]));

/**
 * Processes an order for a user, applying tier and category discounts.
 * 
 * @param {string} userId - The ID of the user placing the order
 * @param {Item[]} items - Array of items to process
 * @returns {string} Formatted string with the final total
 * @throws {Error} If the user is not found
 */
const processOrder = (userId, items) => {
    // Early return / fast lookup
    const user = usersMap.get(userId);

    if (!user) {
        throw new Error(`User with ID "${userId}" not found.`);
    }

    const { name, tier, joined } = user;

    /* 
     * Calculate total price using reduce (cleaner pattern than imperative loop)
     * 1. Apply category discount
     * 2. Apply tier discount (Gold gets additional 10% off)
     */
    const total = items.reduce((acc, { price, cat }) => {
        const categoryDiscount = discountsMap.get(cat) || 0;
        const priceAfterCategoryDiscount = price * (1 - categoryDiscount);

        const tierDiscountMultiplier = tier === 'gold' ? 0.9 : 1.0;
        const finalItemPrice = priceAfterCategoryDiscount * tierDiscountMultiplier;

        return acc + finalItemPrice;
    }, 0);

    // Apply loyalty discount for long-term members (joined before 2015)
    const loyaltyDiscount = joined < 2015 ? 5 : 0;
    const finalTotal = total - loyaltyDiscount;

    return `Total for ${name} is: ${finalTotal}`;
};

// Example usage
try {
    console.log(processOrder("001", [{ price: 100, cat: "electronics" }, { price: 50, cat: "books" }]));
} catch (error) {
    console.error(error.message);
}