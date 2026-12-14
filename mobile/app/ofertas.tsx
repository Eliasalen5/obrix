import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useLocalSearchParams } from "expo-router";
import {
  ofertasPublicasApi,
  type OfertaPublica,
} from "@shared/api/ofertasPublicasClient";
import { subcategoriasDe } from "@shared/catalogo/categorias";
import { colors, radius } from "@/theme";

const money = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

function primerParam(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

export default function OfertasScreen() {
  const params = useLocalSearchParams<{
    categoria?: string | string[];
    subcategoria?: string | string[];
  }>();
  const categoria = primerParam(params.categoria);
  const [subcategoria, setSubcategoria] = useState(
    () => primerParam(params.subcategoria) ?? "",
  );
  const [ofertas, setOfertas] = useState<OfertaPublica[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setError(null);
    const res = await ofertasPublicasApi.list({
      categoria,
      subcategoria: subcategoria || undefined,
    });
    if (res.ok) setOfertas(res.data);
    else setError(res.error);
  }, [categoria, subcategoria]);

  useEffect(() => {
    setCargando(true);
    cargar().finally(() => setCargando(false));
  }, [cargar]);

  const refrescar = useCallback(async () => {
    setRefrescando(true);
    await cargar();
    setRefrescando(false);
  }, [cargar]);

  const subcategorias = categoria ? subcategoriasDe(categoria) : [];

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <Stack.Screen options={{ title: categoria ?? "Ofertas" }} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refrescando} onRefresh={refrescar} />
        }
      >
        {subcategorias.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <Pressable
              style={[styles.chip, !subcategoria && styles.chipActive]}
              onPress={() => setSubcategoria("")}
            >
              <Text
                style={[styles.chipText, !subcategoria && styles.chipTextActive]}
              >
                Todas
              </Text>
            </Pressable>
            {subcategorias.map((s) => {
              const activa = subcategoria === s;
              return (
                <Pressable
                  key={s}
                  style={[styles.chip, activa && styles.chipActive]}
                  onPress={() => setSubcategoria(s)}
                >
                  <Text
                    style={[styles.chipText, activa && styles.chipTextActive]}
                  >
                    {s}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {cargando ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} size="large" />
          </View>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : ofertas.length === 0 ? (
          <Text style={styles.empty}>
            No hay ofertas disponibles para este rubro.
          </Text>
        ) : (
          ofertas.map((oferta) => {
            const detalle = [oferta.marca || oferta.producto.marca, oferta.presentacion]
              .filter(Boolean)
              .join(" · ");
            return (
              <View key={oferta.id} style={styles.card}>
                <Text style={styles.nombre}>{oferta.producto.nombre}</Text>
                <Text style={styles.meta}>
                  {detalle || oferta.producto.unidad}
                </Text>
                <Text style={styles.precio}>
                  {money.format(oferta.precio)}
                  <Text style={styles.unidad}> / {oferta.producto.unidad}</Text>
                </Text>
                <View style={styles.comercio}>
                  <Text style={styles.comercioNombre}>
                    {oferta.comercio.nombre}
                  </Text>
                  <Text style={styles.comercioMeta}>
                    {oferta.comercio.direccion} · {oferta.comercio.localidad}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 40 },
  chips: { gap: 8, paddingBottom: 16 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  center: { paddingVertical: 60, alignItems: "center" },
  empty: { color: colors.muted, fontSize: 15, paddingVertical: 20 },
  error: { color: colors.danger, paddingVertical: 20 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  nombre: { fontSize: 16, fontWeight: "700", color: colors.text },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  precio: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
    marginTop: 10,
  },
  unidad: { fontSize: 13, fontWeight: "600", color: colors.muted },
  comercio: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  comercioNombre: { fontSize: 14, fontWeight: "700", color: colors.text },
  comercioMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
