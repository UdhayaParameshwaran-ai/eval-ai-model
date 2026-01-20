/**
 * Sample users data.
 * @type {Array<{id:string, name:string, tier:string, joined:number}>}
 */
const users = [
    { id: "001", name: "Alice", tier: "gold", joined: 2012 },
    { id: "002", name: "Bob", tier: "silver", joined: 2024 },
];

/**
 * Category discount rates.
 * @type {Array<{category:string, rate:number}>}
 */
const categoryDiscounts = [
    { category: "electronics", rate: 0.10 },
    { category: "books", rate: 0.05 },
];

// Create lookup maps for O(1) access
/** @type {Map<string, {id:string, name:string, tier:string, joined:number}>} */
const userMap = new Map(users.map((u) => [u.id, u]));
/** @type {Map<string, number}>} */
const categoryRateMap = new Map(
    categoryDiscounts.map((c) => [c.category, c.rate])
);

/**
 * Process an order and calculate the final total.
 * @param {string} userId - Identifier of the user placing the order.
 * @param {Array<{price:number, cat:string}>} items - List of items in the order.
 * @returns {string} Formatted total string.
 * @throws {Error} If the user is not found.
 */
const processOrder = (userId, items) => {
    const user = userMap.get(userId);
    if (!user) {
        throw new Error(`User with id ${userId} not found`);
    }

    let finalTotal = 0;
    for (const { price, cat } of items) {
        const discountRate = categoryRateMap.get(cat) ?? 0;
        let itemPrice = price * (1 - discountRate);
        if (user.tier === "gold") {
            itemPrice *= 0.9;
        }
        finalTotal += itemPrice;
    }

    if (user.joined < 2015) {
        finalTotal -= 5;
    }

    return `Total for ${user.name} is: ${finalTotal}`;
};

// Example usage
console.log(
    processOrder("001", [
        { price: 100, cat: "electronics" },
        { price: 50, cat: "books" },
    ])
);