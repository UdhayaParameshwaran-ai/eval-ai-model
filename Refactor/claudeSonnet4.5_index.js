/**
 * @typedef {Object} User
 * @property {string} id - Unique user identifier
 * @property {string} name - User's display name
 * @property {'gold' | 'silver' | 'bronze'} tier - User's membership tier
 * @property {number} joined - Year the user joined
 */

/**
 * @typedef {Object} CategoryDiscount
 * @property {string} category - Product category name
 * @property {number} rate - Discount rate (0-1)
 */

/**
 * @typedef {Object} OrderItem
 * @property {number} price - Item price before discounts
 * @property {string} cat - Item category
 */

/**
 * @typedef {Object} OrderResult
 * @property {string} userName - Name of the user
 * @property {number} total - Final calculated total
 * @property {string} message - Formatted result message
 */

// User database
const users = [
    { id: "001", name: "Alice", tier: "gold", joined: 2012 },
    { id: "002", name: "Bob", tier: "silver", joined: 2024 }
];

// Category discount configuration
const categoryDiscounts = [
    { category: "electronics", rate: 0.10 },
    { category: "books", rate: 0.05 }
];

// Constants
const TIER_DISCOUNTS = {
    gold: 0.10,
    silver: 0.05,
    bronze: 0
};

const LOYALTY_BONUS_THRESHOLD = 2015;
const LOYALTY_BONUS_AMOUNT = 5;

// O(1) lookup maps - created once for performance
const userMap = new Map(users.map(user => [user.id, user]));
const categoryDiscountMap = new Map(categoryDiscounts.map(discount => [discount.category, discount.rate]));

/**
 * Calculates the discounted price for a single item based on category and user tier
 * @param {OrderItem} item - The item to calculate price for
 * @param {User} user - The user making the purchase
 * @returns {number} The final price after all applicable discounts
 */
const calculateItemPrice = (item, user) => {
    const { price, cat } = item;
    let finalPrice = price;

    // Apply category discount if applicable
    const categoryDiscountRate = categoryDiscountMap.get(cat);
    if (categoryDiscountRate) {
        finalPrice *= (1 - categoryDiscountRate);
    }

    // Apply tier discount if applicable
    const tierDiscountRate = TIER_DISCOUNTS[user.tier] || 0;
    if (tierDiscountRate > 0) {
        finalPrice *= (1 - tierDiscountRate);
    }

    return finalPrice;
};

/**
 * Applies loyalty bonus for long-term customers
 * @param {number} total - The current total
 * @param {User} user - The user making the purchase
 * @returns {number} The total after loyalty bonus is applied
 */
const applyLoyaltyBonus = (total, user) => {
    return user.joined < LOYALTY_BONUS_THRESHOLD
        ? total - LOYALTY_BONUS_AMOUNT
        : total;
};

/**
 * Processes an order for a user with the given items
 * @param {string} userId - The unique identifier of the user
 * @param {OrderItem[]} items - Array of items in the order
 * @returns {OrderResult} Object containing user name, total, and formatted message
 * @throws {Error} If user is not found or items array is invalid
 */
const processOrder = (userId, items) => {
    // Input validation
    if (!userId || typeof userId !== 'string') {
        throw new Error('Invalid user ID: must be a non-empty string');
    }

    if (!Array.isArray(items) || items.length === 0) {
        throw new Error('Invalid items: must be a non-empty array');
    }

    // O(1) user lookup using Map
    const user = userMap.get(userId);

    // Early return for user not found
    if (!user) {
        throw new Error(`User not found with ID: ${userId}`);
    }

    // Calculate total using reduce for functional approach
    const subtotal = items.reduce((total, item) => {
        // Validate item structure
        if (typeof item.price !== 'number' || item.price < 0) {
            throw new Error(`Invalid item price: ${item.price}`);
        }
        if (!item.cat || typeof item.cat !== 'string') {
            throw new Error('Invalid item category');
        }

        return total + calculateItemPrice(item, user);
    }, 0);

    // Apply loyalty bonus
    const finalTotal = applyLoyaltyBonus(subtotal, user);

    // Return structured result
    return {
        userName: user.name,
        total: parseFloat(finalTotal.toFixed(2)),
        message: `Total for ${user.name} is: $${finalTotal.toFixed(2)}`
    };
};

// Example usage with error handling
try {
    const result = processOrder("001", [
        { price: 100, cat: "electronics" },
        { price: 50, cat: "books" }
    ]);
    console.log(result.message);
} catch (error) {
    console.error(`Order processing failed: ${error.message}`);
}