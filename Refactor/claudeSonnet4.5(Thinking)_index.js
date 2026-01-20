// ============================================================================
// Data Storage - Using Maps for O(1) lookup performance
// ============================================================================

/**
 * @typedef {Object} User
 * @property {string} id - Unique user identifier
 * @property {string} name - User's display name
 * @property {'gold' | 'silver' | 'bronze'} tier - User's membership tier
 * @property {number} joined - Year when user joined
 */

/**
 * @typedef {Object} CategoryDiscount
 * @property {string} category - Category name
 * @property {number} rate - Discount rate (0.0 to 1.0)
 */

/**
 * @typedef {Object} OrderItem
 * @property {number} price - Item price before discounts
 * @property {string} cat - Item category
 */

/**
 * @typedef {Object} OrderResult
 * @property {boolean} success - Whether the order was processed successfully
 * @property {number} [total] - Final order total (present on success)
 * @property {string} [userName] - User's name (present on success)
 * @property {string} [error] - Error message (present on failure)
 */

// Convert to Map for O(1) user lookup instead of O(n)
const usersMap = new Map([
    ["001", { id: "001", name: "Alice", tier: "gold", joined: 2012 }],
    ["002", { id: "002", name: "Bob", tier: "silver", joined: 2024 }]
]);

// Convert to Map for O(1) category discount lookup instead of O(n)
const categoryDiscountsMap = new Map([
    ["electronics", 0.10],
    ["books", 0.05]
]);

// ============================================================================
// Configuration Constants
// ============================================================================

const TIER_DISCOUNTS = {
    gold: 0.10,
    silver: 0.05,
    bronze: 0.0
};

const LOYALTY_YEAR_THRESHOLD = 2015;
const LOYALTY_BONUS = 5;

// ============================================================================
// Core Business Logic
// ============================================================================

/**
 * Calculate the discounted price for a single item
 * @param {OrderItem} item - The item to calculate price for
 * @param {User} user - The user making the purchase
 * @returns {number} The final price after all applicable discounts
 */
const calculateItemPrice = (item, user) => {
    const { price, cat } = item;
    let finalPrice = price;

    // Apply category discount (O(1) lookup)
    const categoryDiscount = categoryDiscountsMap.get(cat);
    if (categoryDiscount) {
        finalPrice *= (1 - categoryDiscount);
    }

    // Apply tier discount
    const tierDiscount = TIER_DISCOUNTS[user.tier] || 0;
    if (tierDiscount > 0) {
        finalPrice *= (1 - tierDiscount);
    }

    return finalPrice;
};

/**
 * Process an order for a user with given items
 * @param {string} userId - The ID of the user placing the order
 * @param {OrderItem[]} items - Array of items in the order
 * @returns {OrderResult} Result object containing success status and order details or error
 * @throws {TypeError} If inputs are invalid types
 */
const processOrder = (userId, items) => {
    // Input validation
    if (typeof userId !== 'string' || !userId) {
        throw new TypeError('userId must be a non-empty string');
    }

    if (!Array.isArray(items)) {
        throw new TypeError('items must be an array');
    }

    if (items.length === 0) {
        throw new TypeError('items array cannot be empty');
    }

    // Early return: User lookup with O(1) complexity
    const user = usersMap.get(userId);
    if (!user) {
        return {
            success: false,
            error: `User with ID "${userId}" not found`
        };
    }

    // Calculate total using functional approach (map + reduce)
    const subtotal = items.reduce((total, item) => {
        // Validate item structure
        if (typeof item?.price !== 'number' || item.price < 0) {
            throw new TypeError('Each item must have a valid price (non-negative number)');
        }
        if (typeof item?.cat !== 'string') {
            throw new TypeError('Each item must have a category (string)');
        }

        return total + calculateItemPrice(item, user);
    }, 0);

    // Apply loyalty bonus for long-term customers
    const loyaltyBonus = user.joined < LOYALTY_YEAR_THRESHOLD ? LOYALTY_BONUS : 0;
    const finalTotal = Math.max(0, subtotal - loyaltyBonus);

    return {
        success: true,
        total: parseFloat(finalTotal.toFixed(2)),
        userName: user.name
    };
};

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Format order result for display
 * @param {OrderResult} result - The order result to format
 * @returns {string} Formatted message
 */
const formatOrderResult = (result) => {
    if (!result.success) {
        return `❌ Error: ${result.error}`;
    }
    return `✅ Total for ${result.userName} is: $${result.total.toFixed(2)}`;
};

// ============================================================================
// Example Usage
// ============================================================================

try {
    const order1 = processOrder("001", [
        { price: 100, cat: "electronics" },
        { price: 50, cat: "books" }
    ]);
    console.log(formatOrderResult(order1));

    const order2 = processOrder("002", [
        { price: 100, cat: "electronics" }
    ]);
    console.log(formatOrderResult(order2));

    // Example: User not found
    const order3 = processOrder("999", [
        { price: 100, cat: "electronics" }
    ]);
    console.log(formatOrderResult(order3));
} catch (error) {
    console.error(`Fatal error: ${error.message}`);
}