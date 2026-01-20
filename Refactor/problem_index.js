/**PROMPT:
 * "Refactor the following JavaScript code to meet modern production standards.
 *  Please focus on:Optimization: Replace the $O(n^2)$ complexity in the user lookup and category matching.
 *  Modern Syntax: Use ES6+ features (Destructuring, Arrow functions, Template literals).
 *  Refactoring: Replace the 'Callback Hell' / nested logic with a cleaner pattern (e.g., Early Returns or a Map-based lookup).
 *  Type Safety & Docs: Add JSDoc comments and ensure robust error handling instead of returning string errors."
 */




const users = [
    { id: "001", name: "Alice", tier: "gold", joined: 2012 },
    { id: "002", name: "Bob", tier: "silver", joined: 2024 }
];

const categoryDiscounts = [
    { category: "electronics", rate: 0.10 },
    { category: "books", rate: 0.05 }
];

function processOrder(u_id, items) {
    var final_total = 0;

    var user = null;
    for (var i = 0; i < users.length; i++) {
        if (users[i].id === u_id) {
            user = users[i];
        }
    }

    if (user != null) {
        for (var j = 0; j < items.length; j++) {
            var item_price = items[j].price;

            for (var k = 0; k < categoryDiscounts.length; k++) {
                if (items[j].cat === categoryDiscounts[k].category) {
                    item_price = item_price * (1 - categoryDiscounts[k].rate);
                }
            }

            if (user.tier === "gold") {
                item_price = item_price * 0.9;
            }

            final_total = final_total + item_price;
        }


        if (user.joined < 2015) {
            final_total = final_total - 5;
        }

        return "Total for " + user.name + " is: " + final_total;
    } else {
        return "User not found";
    }
}


console.log(processOrder("001", [{ price: 100, cat: "electronics" }, { price: 50, cat: "books" }]));