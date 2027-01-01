import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";

/**
 * Read-only view of Stripe products/prices returned by the server
 * (stripe.getProducts). There is no create/edit product API yet, so
 * this page does not pretend to add or change anything.
 */
export function AdminProductManagement() {
  const productsQuery = trpc.stripe.getProducts.useQuery(undefined, { retry: false });

  if (productsQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  const products = productsQuery.data?.products ?? [];
  const prices = productsQuery.data?.prices ?? [];

  return (
    <div className="space-y-6 p-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold">Products</h1>
        <p className="text-gray-600">
          Stripe products and prices configured on the server. This view is read-only.
        </p>
      </div>

      {productsQuery.isError ? (
        <Card>
          <CardContent className="pt-6 flex items-center gap-2 text-gray-600">
            <AlertCircle className="w-5 h-5 shrink-0" />
            Products could not be loaded. Stripe may not be configured yet.
          </CardContent>
        </Card>
      ) : products.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-center text-gray-500">
              No products found. Payments may not be enabled yet.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {products.map((product) => {
            const productPrices = prices.filter(
              (price) => price.stripeProductId === product.stripeProductId
            );
            return (
              <Card key={product.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-lg">{product.name}</CardTitle>
                      {product.description && (
                        <CardDescription>{product.description}</CardDescription>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Badge variant="outline">{product.type}</Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <h4 className="font-semibold text-sm mb-2">Prices</h4>
                  {productPrices.length > 0 ? (
                    <div className="space-y-2">
                      {productPrices.map((price) => (
                        <div key={price.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                          <p className="font-semibold">
                            {price.amount.toFixed(2)} {price.currency.toUpperCase()}
                          </p>
                          <p className="text-sm text-gray-600 capitalize">{price.billingCycle}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">No prices defined</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default AdminProductManagement;
