// Firebase Configuration - Replace with your actual config from Firebase Console
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_AUTH_DOMAIN",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_STORAGE_BUCKET",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
};

// Initialize Firebase
let db, storage, isFirebaseReady = false;

try {
    if (firebaseConfig.apiKey !== "YOUR_API_KEY" && typeof firebase !== 'undefined') {
        firebase.initializeApp(firebaseConfig);
        db = firebase.firestore();
        storage = firebase.storage();
        isFirebaseReady = true;
        console.log("Firebase Initialized Successfully");
    } else {
        console.warn("Firebase Config not found or SDK not loaded. Using Demo Mode (Local Storage).");
    }
} catch (error) {
    console.error("Firebase Init Error:", error);
}

// DOM Elements
const addBtn = document.getElementById('add-product-btn');
const fabBtn = document.getElementById('add-product-fab');
const modal = document.getElementById('modal-overlay');
const closeBtn = document.getElementById('close-modal');
const productForm = document.getElementById('product-form');
const productGrid = document.getElementById('product-grid');
const imageInput = document.getElementById('product-image');
const imageDropzone = document.getElementById('image-dropzone');
const imagePreview = document.getElementById('image-preview');
const uploadPlaceholder = document.getElementById('upload-placeholder');
const noProducts = document.getElementById('no-products');
const submitBtn = document.getElementById('submit-btn');
const modalTitle = document.getElementById('modal-title');
const editIdInput = document.getElementById('edit-id');

// --- State Management ---
let products = [];

// --- Modal Logic ---
const openModal = () => {
    modalTitle.textContent = "Add New Product";
    editIdInput.value = "";
    submitBtn.querySelector('span').textContent = "Create Product";
    modal.classList.remove('hidden');
};

addBtn.addEventListener('click', openModal);
fabBtn.addEventListener('click', openModal);

closeBtn.addEventListener('click', closeModal);
modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
});

function closeModal() {
    modal.classList.add('hidden');
    productForm.reset();
    resetImagePreview();
}

// --- Image Handling ---
imageDropzone.addEventListener('click', () => imageInput.click());

imageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            imagePreview.src = e.target.result;
            imagePreview.classList.remove('hidden');
            uploadPlaceholder.classList.add('hidden');
        };
        reader.readAsDataURL(file);
    }
});

function resetImagePreview() {
    imagePreview.src = '#';
    imagePreview.classList.add('hidden');
    uploadPlaceholder.classList.remove('hidden');
}

// --- Product Logic ---

// Format Time
function formatTime(date) {
    if (!date) return '';
    const d = date instanceof Date ? date : (date.toDate ? date.toDate() : new Date(date));
    return d.toLocaleString('en-US', { 
        hour: 'numeric', 
        minute: 'numeric', 
        hour12: true, 
        day: 'numeric', 
        month: 'short' 
    });
}

// Load Products
async function loadProducts() {
    if (isFirebaseReady) {
        db.collection("products").orderBy("createdAt", "desc")
            .onSnapshot((snapshot) => {
                products = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                renderProducts();
            });
    } else {
        const saved = localStorage.getItem('local_products');
        products = saved ? JSON.parse(saved) : [];
        renderProducts();
    }
}

// Render Products
function renderProducts() {
    productGrid.innerHTML = '';
    
    if (products.length === 0) {
        productGrid.appendChild(noProducts);
        noProducts.classList.remove('hidden');
        return;
    }

    noProducts.classList.add('hidden');

    products.forEach(product => {
        const card = document.createElement('div');
        card.className = 'product-card';
        card.innerHTML = `
            <img src="${product.imageUrl || 'https://via.placeholder.com/300'}" class="card-image" alt="${product.name}">
            <div class="card-actions" style="display: flex; flex-direction: column; gap: 8px;">
                <button class="btn-edit" onclick="openEditModal('${product.id}')">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn-delete" onclick="deleteProduct('${product.id}', '${product.imagePath || ''}')">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
            <div class="card-info">
                <h3 class="card-name">${product.name}</h3>
                <p class="card-price">$${parseFloat(product.price).toFixed(2)}</p>
                <span class="card-time"><i class="far fa-clock"></i> ${formatTime(product.createdAt)}</span>
            </div>
        `;
        productGrid.appendChild(card);
    });
}

// Open Edit Modal
window.openEditModal = function(id) {
    const product = products.find(p => p.id === id);
    if (!product) return;

    modalTitle.textContent = "Edit Product";
    editIdInput.value = product.id;
    document.getElementById('product-name').value = product.name;
    document.getElementById('product-price').value = product.price;
    
    // Show current image
    imagePreview.src = product.imageUrl;
    imagePreview.classList.remove('hidden');
    uploadPlaceholder.classList.add('hidden');

    submitBtn.querySelector('span').textContent = "Update Product";
    modal.classList.remove('hidden');
};

// Add/Update Product
productForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const editId = editIdInput.value;
    const name = document.getElementById('product-name').value;
    const price = document.getElementById('product-price').value;
    const file = imageInput.files[0];

    // For updates, file is optional if they keep the old image
    if (!editId && !file) {
        alert("Please select an image");
        return;
    }

    setLoading(true);

    try {
        if (isFirebaseReady) {
            let imageUrl = '';
            let imagePath = '';

            // If a new file is selected, upload it
            if (file) {
                const storageRef = storage.ref(`products/${Date.now()}_${file.name}`);
                const snapshot = await storageRef.put(file);
                imageUrl = await snapshot.ref.getDownloadURL();
                imagePath = snapshot.ref.fullPath;
            }

            if (editId) {
                // Update existing
                const updateData = { name, price };
                if (imageUrl) {
                    updateData.imageUrl = imageUrl;
                    updateData.imagePath = imagePath;
                }
                await db.collection("products").doc(editId).update(updateData);
            } else {
                // Create new
                await db.collection("products").add({
                    name,
                    price,
                    imageUrl,
                    imagePath,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            }
        } else {
            // Demo Mode: Local Storage
            const saveToLocal = (imgUrl) => {
                if (editId) {
                    const index = products.findIndex(p => p.id === editId);
                    if (index !== -1) {
                        products[index].name = name;
                        products[index].price = price;
                        if (imgUrl) products[index].imageUrl = imgUrl;
                    }
                } else {
                    const newProduct = {
                        id: Date.now().toString(),
                        name,
                        price,
                        imageUrl: imgUrl,
                        createdAt: new Date()
                    };
                    products.unshift(newProduct);
                }
                localStorage.setItem('local_products', JSON.stringify(products));
                renderProducts();
                closeModal();
                setLoading(false);
            };

            if (file) {
                const reader = new FileReader();
                reader.readAsDataURL(file);
                reader.onload = () => saveToLocal(reader.result);
            } else {
                saveToLocal();
            }
            return;
        }
        closeModal();
    } catch (error) {
        console.error("Error saving product:", error);
        alert("Failed to save product.");
    } finally {
        setLoading(false);
    }
});

// Delete Product
window.deleteProduct = async function(id, imagePath) {
    if (!confirm("Are you sure you want to delete this product?")) return;

    try {
        if (isFirebaseReady) {
            await db.collection("products").doc(id).delete();
            if (imagePath) {
                await storage.ref(imagePath).delete();
            }
        } else {
            products = products.filter(p => p.id !== id);
            localStorage.setItem('local_products', JSON.stringify(products));
            renderProducts();
        }
    } catch (error) {
        console.error("Error deleting product:", error);
    }
};

// UI Helpers
function setLoading(loading) {
    const loader = submitBtn.querySelector('.loader');
    const btnText = submitBtn.querySelector('span');
    
    if (loading) {
        loader.classList.remove('hidden');
        btnText.textContent = 'Processing...';
        submitBtn.disabled = true;
    } else {
        loader.classList.add('hidden');
        btnText.textContent = editIdInput.value ? 'Update Product' : 'Create Product';
        submitBtn.disabled = false;
    }
}

// Initial Load
loadProducts();
