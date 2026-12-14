import {
  View,
  Text,
  Image,
  Pressable,
  StyleSheet,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { CATEGORIAS } from "@shared/catalogo/categorias";
import { API_URL } from "@/config";
import { colors, radius } from "@/theme";

export default function CategoriasScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Categorías</Text>
        <Text style={styles.hint}>
          Elegí un rubro para ver las ofertas de los comercios.
        </Text>

        {CATEGORIAS.map((cat) => (
          <Pressable
            key={cat.slug}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel={cat.nombre}
            onPress={() =>
              router.push({
                pathname: "/ofertas",
                params: { categoria: cat.nombre },
              })
            }
          >
            <Image
              source={{ uri: `${API_URL}${cat.img}` }}
              style={styles.thumb}
              resizeMode="cover"
            />
            <View style={styles.flex}>
              <Text style={styles.nombre}>{cat.nombre}</Text>
              <Text style={styles.sub} numberOfLines={2}>
                {cat.subcategorias.join(" · ")}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: "800", color: colors.text },
  hint: { color: colors.muted, fontSize: 14, marginTop: 4, marginBottom: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 12,
  },
  thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: colors.border },
  flex: { flex: 1 },
  nombre: { fontSize: 16, fontWeight: "700", color: colors.text },
  sub: { color: colors.muted, fontSize: 12, marginTop: 4 },
  chevron: { color: colors.muted, fontSize: 24, fontWeight: "700" },
});
