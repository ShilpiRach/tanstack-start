import { createFileRoute } from '@tanstack/react-router'
import { getProduct } from '../server/functions'

export const Route = createFileRoute('/products/$slug')({
  loader: ({ params }) => getProduct({ data: params.slug }),
  component: Product,
  notFoundComponent: ProductNotFound,
})

function Product() {
  const product = Route.useLoaderData()
  return (
    <section>
      <h1>{product.name}</h1>
      <p>
        Slug <code>{product.slug}</code>, price {product.price}.
      </p>
    </section>
  )
}

function ProductNotFound() {
  const { slug } = Route.useParams()
  return (
    <section>
      <h1>TanStack Start product not found</h1>
      <p>
        No product matches <code>{slug}</code>.
      </p>
    </section>
  )
}
